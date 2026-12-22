using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Net;
using System.Text;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;
using MediaBrowser.Controller.Library;
using MediaBrowser.Controller.MediaEncoding;
using MediaBrowser.Controller.Session;
using Microsoft.AspNetCore.Http;

namespace Jellyfin.Plugin.PlaybackReporting.Data;

/// <summary>
/// Tie a Jellyfin session to its exact play session. No polling or process
/// enumeration: only inspect an active job when an administrator asks for it.
/// </summary>
public sealed class StreamDiagnostics(IHttpContextAccessor http, ITranscodeManager transcodes)
{
    private sealed record Playback(Guid Item, string? PlaySession, string? Connection, string? Protocol);
    private readonly ConcurrentDictionary<string, Playback> _playing = new();

    public void Observe(PlaybackProgressEventArgs e, bool start = false)
    {
        var sessionId = e.Session?.Id;
        var itemId = e.MediaInfo?.Id ?? e.Item?.Id;
        if (string.IsNullOrEmpty(sessionId) || itemId is null || itemId == Guid.Empty)
        {
            return;
        }

        if (e is PlaybackStopEventArgs)
        {
            if (_playing.TryGetValue(sessionId, out var old) && old.Item == itemId &&
                (string.IsNullOrEmpty(e.PlaySessionId) || e.PlaySessionId == old.PlaySession))
            {
                _playing.TryRemove(new KeyValuePair<string, Playback>(sessionId, old));
            }

            return;
        }

        // Only consume the network category of this player's own HTTP request.
        // A session update may also be automated or arrive via a WebSocket.
        var context = e.IsAutomated ? null : http.HttpContext;
        string? connection = null;
        string? protocol = null;
        if (context?.Request.Path.Value?.Contains("/Sessions/Playing", StringComparison.OrdinalIgnoreCase) == true)
        {
            var peer = context.Connection.RemoteIpAddress;
            if (peer?.IsIPv4MappedToIPv6 == true)
            {
                peer = peer.MapToIPv4();
            }

            bool loopback = peer != null && IPAddress.IsLoopback(peer);
            // Display hints only, never used as a trust decision. Accept just a
            // single forwarded address from a local proxy, not a client chain.
            if (loopback && IPAddress.TryParse(context.Request.Headers["X-Forwarded-For"].ToString(), out var forwarded))
            {
                connection = NetworkLabel(forwarded) + " via proxy";
                protocol = context.Request.Headers["X-Forwarded-Proto"].ToString() switch
                {
                    "https" => "HTTPS",
                    "http" => "HTTP",
                    _ => null
                };
            }
            else if (peer != null && !loopback)
            {
                connection = NetworkLabel(peer);
                protocol = context.Request.IsHttps ? "HTTPS" : "HTTP";
            }
        }

        _playing.TryGetValue(sessionId, out var previous);
        if (start || previous?.Item != itemId || (!string.IsNullOrEmpty(e.PlaySessionId) && previous.PlaySession != e.PlaySessionId))
        {
            previous = null;
        }

        _playing[sessionId] = new Playback(itemId.Value,
            string.IsNullOrEmpty(e.PlaySessionId) ? previous?.PlaySession : e.PlaySessionId,
            connection ?? previous?.Connection, protocol ?? previous?.Protocol);
    }

    public void EndSession(object? sender, SessionEventArgs e)
    {
        if (!string.IsNullOrEmpty(e.SessionInfo?.Id))
        {
            _playing.TryRemove(e.SessionInfo.Id, out _);
        }
    }

    public static string NetworkLabel(IPAddress address)
    {
        if (address.IsIPv4MappedToIPv6)
        {
            address = address.MapToIPv4();
        }

        if (IPAddress.IsLoopback(address))
        {
            return "Loopback";
        }

        byte[] bytes = address.GetAddressBytes();
        if (bytes.Length == 4)
        {
            bool local = bytes is [10, ..] or [172, >= 16 and <= 31, ..] or [192, 168, ..] or [169, 254, ..];
            return local ? "Private IPv4" : "Remote IPv4";
        }

        return address.IsIPv6LinkLocal || (bytes[0] & 0xfe) == 0xfc ? "Private IPv6" : "Remote IPv6";
    }

    public StreamDetails? Describe(SessionInfo session)
    {
        var item = session.NowPlayingItem;
        if (item == null || string.IsNullOrEmpty(session.Id) || !_playing.TryGetValue(session.Id, out var play) || play.Item != item.Id)
        {
            return null;
        }

        var result = new StreamDetails(session.Id, item.Id, play.Connection, play.Protocol);
        if (string.IsNullOrEmpty(play.PlaySession) || session.TranscodingInfo == null)
        {
            return result;
        }

        try
        {
            var job = transcodes.GetTranscodingJob(play.PlaySession);
            if (job == null || job.PlaySessionId != play.PlaySession || string.IsNullOrEmpty(job.DeviceId) ||
                job.DeviceId != session.DeviceId || job.HasExited || job.Process is not { HasExited: false } process)
            {
                return result;
            }

            if (!string.IsNullOrEmpty(job.MediaSource?.Id) && !string.IsNullOrEmpty(session.PlayState?.MediaSourceId) &&
                !string.Equals(job.MediaSource.Id, session.PlayState.MediaSourceId, StringComparison.OrdinalIgnoreCase))
            {
                return result;
            }

            var details = EncoderDetails.Read(process, job.Type);
            if (!process.HasExited && !job.HasExited && ReferenceEquals(job.Process, process))
            {
                return result with { Encoder = details };
            }
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or InvalidOperationException or
            System.ComponentModel.Win32Exception or NotSupportedException or ArgumentException)
        {
            // A job can finish between lookup and inspection, or procfs may be
            // unavailable. Never substitute a GPU based on system utilization.
        }

        return result;
    }
}

public sealed record StreamDetails(
    [property: JsonPropertyName("sessionId")] string SessionId,
    [property: JsonPropertyName("itemId")] Guid ItemId,
    [property: JsonPropertyName("connection")] string? Connection,
    [property: JsonPropertyName("protocol")] string? Protocol,
    [property: JsonPropertyName("encoder")] EncoderDetails? Encoder = null);

/// <summary>Allowlisted facts only. Never return arguments, paths, process IDs or raw endpoints.</summary>
public sealed record EncoderDetails(
    [property: JsonPropertyName("videoEncoder")] string? VideoEncoder,
    [property: JsonPropertyName("audioEncoder")] string? AudioEncoder,
    [property: JsonPropertyName("decoder")] string? Decoder,
    [property: JsonPropertyName("toneMapped")] bool ToneMapped,
    [property: JsonPropertyName("outputSdr")] bool OutputSdr,
    [property: JsonPropertyName("hls")] bool Hls,
    [property: JsonPropertyName("gpuIndex")] int? GpuIndex,
    [property: JsonPropertyName("gpuName")] string? GpuName)
{
    public static EncoderDetails Read(Process process, TranscodingJobType type)
    {
        // On Linux an encoder launcher can exec a different FFmpeg command.
        // Read the actual argv, not user-controlled formatted log text.
        if (!OperatingSystem.IsLinux())
        {
            return Decode(process.StartInfo.ArgumentList, type, Array.Empty<int>());
        }

        var proc = $"/proc/{process.Id}";
        using var cmd = File.OpenRead(proc + "/cmdline");
        byte[] bytes = new byte[65536];
        var length = cmd.ReadAtLeast(bytes, bytes.Length, throwOnEndOfStream: false);
        if (length == 0 || length == bytes.Length || bytes[length - 1] != 0)
        {
            throw new IOException("Encoder arguments unavailable.");
        }

        string[] args = Encoding.UTF8.GetString(bytes, 0, length).Split('\0');
        var details = Decode(args, type, OpenDevices(proc));
        if (details.GpuIndex is not int index || !Directory.Exists("/proc/driver/nvidia/gpus"))
        {
            return details;
        }

        foreach (var card in Directory.EnumerateDirectories("/proc/driver/nvidia/gpus"))
        {
            var data = File.ReadAllText(Path.Combine(card, "information"));
            var minor = Regex.Match(data, @"(?m)^Device Minor:\s*(\d+)\s*$");
            var model = Regex.Match(data, @"(?m)^Model:[ \t]*([\w .-]{1,80})$");
            if (model.Success && int.TryParse(minor.Groups[1].Value, out var value) && value == index)
            {
                return details with { GpuName = model.Groups[1].Value.Trim() };
            }
        }

        return details;
    }

    private static IEnumerable<int> OpenDevices(string proc)
    {
        foreach (var fd in Directory.EnumerateFiles(proc + "/fd").Take(2048))
        {
            string? target;
            try
            {
                target = new FileInfo(fd).LinkTarget;
            }
            catch (IOException)
            {
                // Segment files open and close while the job runs.
                continue;
            }

            const string Prefix = "/dev/nvidia";
            if (target?.StartsWith(Prefix, StringComparison.Ordinal) == true && int.TryParse(target.AsSpan(Prefix.Length), out int index) && index >= 0)
            {
                yield return index;
            }
        }
    }

    public static EncoderDetails Decode(IList<string> args, TranscodingJobType type, IEnumerable<int> devices)
    {
        string? Find(params string[] flags)
        {
            for (var i = args.Count - 2; i >= 0; --i)
            {
                if (flags.Contains(args[i], StringComparer.Ordinal))
                {
                    return args[i + 1];
                }
            }

            return null;
        }

        var video = Find("-c:v", "-c:v:0", "-codec:v", "-codec:v:0");
        var audio = Find("-c:a", "-c:a:0", "-codec:a", "-codec:a:0");
        var hw = Find("-hwaccel");
        var filter = Find("-vf", "-filter_complex") ?? string.Empty;
        var gpu = devices.Distinct().Take(2).ToArray();
        bool toneMap = filter.Contains("tonemap", StringComparison.OrdinalIgnoreCase);
        return new EncoderDetails(
            video is "copy" or "h264_nvenc" or "hevc_nvenc" or "av1_nvenc" or "libx264" or "libx265" or "libsvtav1" or "libvpx-vp9" or "h264_qsv" or "hevc_qsv" or "h264_vaapi" or "hevc_vaapi" ? video : null,
            audio is "copy" or "aac" or "libfdk_aac" or "ac3" or "eac3" or "libopus" or "flac" or "libmp3lame" or "libvorbis" or "dca" ? audio : null,
            hw == "cuda" ? "cuda" : hw == "none" ? "software" : null,
            toneMap,
            toneMap && filter.Contains("bt709", StringComparison.OrdinalIgnoreCase),
            type == TranscodingJobType.Hls,
            gpu.Length == 1 && (hw == "cuda" || video?.EndsWith("_nvenc", StringComparison.Ordinal) == true) ? gpu[0] : null,
            null);
    }
}
