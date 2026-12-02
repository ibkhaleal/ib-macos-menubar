# iB macOS Menu Bar

An authentic macOS-style top menu bar extension for GNOME Shell, created by **ibkhaleal**.

![GNOME Shell](https://img.shields.io/badge/GNOME%20Shell-45%20|%2046%20|%2047%20|%2048-4a86cf?logo=gnome&logoColor=white)
![License](https://img.shields.io/badge/License-GPL--3.0--or--later-blue.svg)

![iB macOS Menu Bar Screenshot](screenshots/preview.png)

## Features

- **Active Application Menu (Left):** Displays the focused application name in bold (with clean short names such as *Finder*, *Terminal*, *Brave*, and *VLC*) and provides quick actions (*About*, *System Settings*, *Hide*, *Quit*).
- **Classic macOS Menus (Left):** Interactive **File**, **Edit**, **View**, **Window**, and **Help** dropdown menus wired to real GNOME Shell window and system actions (new window, close, screenshot, fullscreen toggle, Mission Control/Overview, minimize, zoom/maximize, keep on top, show on all workspaces, System Monitor, and System Settings).
- **Spotlight Search Button (Right):** Custom symbolic Spotlight icon that toggles GNOME Overview/Search.
- **Control Center Button (Right):** Custom symbolic Control Center icon that opens GNOME Quick Settings.
- **macOS Indicator Ordering & Far-Right Clock (Right):** Orders Quick Settings indicators (`Battery` → `Wi-Fi` → `Volume` → `Bluetooth`) followed by `Search` → `Control Center` → `Clock` pinned to the far right.
- **Clean Enable/Disable Lifecycle:** Fully restores your original clock position, indicator order, and panel styling when disabled.

## Supported GNOME Shell Versions

- GNOME Shell **45, 46, 47, 48**

## Installation

### Option 1: GNOME Extensions (Recommended)
Once published, install directly from [extensions.gnome.org](https://extensions.gnome.org/accounts/profile/ibkhaleal) or search for **iB macOS Menu Bar** in the **Extension Manager** app.

### Option 2: Install from Source
```bash
git clone https://github.com/ibkhaleal/ib-macos-menubar.git
cd ib-macos-menubar
make install
```
Then log out and log back in (Wayland) or press `Alt+F2` → type `r` → `Enter` (X11), and enable it:
```bash
gnome-extensions enable ib-macos-menubar@ibkhaleal.github.io
```

### Build the Release `.zip` Package
```bash
make pack
```
This produces `ib-macos-menubar@ibkhaleal.github.io.shell-extension.zip`, ready for manual installation (`gnome-extensions install --force <zip>`) or upload to `extensions.gnome.org`.

## Author

- **ibkhaleal** — GitHub: [@ibkhaleal](https://github.com/ibkhaleal) · GNOME Extensions: [ibkhaleal](https://extensions.gnome.org/accounts/profile/ibkhaleal)

## License

This project is licensed under the **GNU General Public License v3.0 or later (GPL-3.0-or-later)** — see the [LICENSE](LICENSE) file for details.

> *Disclaimer: This is an independent open-source GNOME Shell extension and is not affiliated with, endorsed by, or sponsored by Apple Inc. macOS and Finder are trademarks of Apple Inc.*
