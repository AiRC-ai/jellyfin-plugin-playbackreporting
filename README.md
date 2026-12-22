<h1 align="center">Jellyfin Playback Reporting Plugin</h1>
<h3 align="center">Part of the <a href="https://jellyfin.org">Jellyfin Project</a></h3>

<p align="center">
<img alt="Plugin Banner" src="https://raw.githubusercontent.com/jellyfin/jellyfin-ux/master/plugins/SVG/jellyfin-plugin-playbackreporting.svg?sanitize=true"/>
<br/>
<br/>
<a href="https://github.com/jellyfin/jellyfin-plugin-playbackreporting/actions?query=workflow%3A%22Test+Build+Plugin%22">
<img alt="GitHub Workflow Status" src="https://img.shields.io/github/workflow/status/jellyfin/jellyfin-plugin-playbackreporting/Test%20Build%20Plugin.svg">
</a>
<a href="https://github.com/jellyfin/jellyfin-plugin-playbackreporting">
<img alt="GPLv3 License" src="https://img.shields.io/github/license/jellyfin/jellyfin-plugin-playbackreporting.svg"/>
</a>
<a href="https://github.com/jellyfin/jellyfin-plugin-playbackreporting/releases">
<img alt="Current Release" src="https://img.shields.io/github/release/jellyfin/jellyfin-plugin-playbackreporting.svg"/>
</a>
</p>

## About

This plugin enables the collection and visualization of user and media activity on your server.
This information can be viewed as a multitude of different graphs, and can also be queried straight from the Jellyfin database.

## Using the reports

- End date is inclusive in the browser's time zone. Four weeks means 28 calendar days including the selected day. Existing timestamps are read in the server's local time, as written by the plugin. No history migration is required.
- Reports ending today refresh every 30 seconds while visible. Use the refresh button for an immediate check. Selecting a past date keeps the report on that date; **Today** returns to live updates.
- **Users** distinguishes Playing and Paused from recorded activity. A live session may appear before the plugin's 20-second qualification period ends. Only recorded plays affect totals. When a matching stop is available in Jellyfin's recent activity log, the card shows **Stopped**; otherwise it shows **Started** rather than guessing an end time.
- Active **Users** cards show the connection category, play method, source and output video/audio, and whether a track is copied or encoded by hardware/software. Open **Stream details** for client, container, codec, subtitle, frame rate, tone mapping and transcode reasons when reported. Bitrate is a media rate, not a network speed test. Connection labels describe the session endpoint, not proof of a particular route or Wi-Fi link.
- An administrator-only endpoint correlates the live Jellyfin play session with its transcoder. On Linux, the report shows a GPU number only when a CUDA/NVENC job has exactly one NVIDIA device open (`/dev/nvidiaN`). Missing, ambiguous or finished jobs do not inherit a GPU from another stream. The report does not need privileged containers, a Docker socket, a monitoring agent or an external service.
- **Playback**: tap a bar or select an interval, then expand a user to see individual plays. **Breakdown**: choose a grouping to compare plays and watch time. **Usage**: tap a weekly cell to read its watch time. **Duration**: select a five-minute bin to see its count.

## Installation

[See the official documentation for install instructions](https://jellyfin.org/docs/general/server/plugins/index.html#installing).

## Build

1. To build this plugin you will need [.NET 10 SDK](https://dotnet.microsoft.com/download/dotnet/10.0).

2. Build plugin with following command
  ```
  dotnet publish Jellyfin.Plugin.PlaybackReporting --configuration Release --output bin
  ```

3. Back up the existing plugin folder and reporting database. With Jellyfin stopped, install only `Jellyfin.Plugin.PlaybackReporting.dll` and `SQLitePCL.pretty.dll` from `bin` in the Playback Reporting plugin directory. Do not copy the server assemblies. Start Jellyfin and reload the dashboard.

## Tests

Run `dotnet test --configuration Release`. The tests use temporary SQLite databases and a simulated playback clock; no running Jellyfin server or user data is needed. For browser validation, use a test server and check all five report tabs at phone and desktop widths. Compare totals across tabs, change the end date and media filters, then start, pause, resume and stop a test play. Check that it appears once, paused time is excluded, and only a visible report follows live activity.

## Releasing

To release the plugin we recommend [JPRM](https://github.com/oddstr13/jellyfin-plugin-repository-manager) that will build and package the plugin.
For additional context and for how to add the packaged plugin zip to a plugin manifest see the [JPRM documentation](https://github.com/oddstr13/jellyfin-plugin-repository-manager) for more info.

## Contributing

We welcome all contributions and pull requests! If you have a larger feature in mind please open an issue so we can discuss the implementation before you start.
In general refer to our [contributing guidelines](https://github.com/jellyfin/.github/blob/master/CONTRIBUTING.md) for further information.

## Licence

This plugins code and packages are distributed under the GPLv3 License. See [LICENSE](./LICENSE) for more information.
