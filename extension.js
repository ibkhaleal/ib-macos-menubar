// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 ibkhaleal

import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import Shell from 'gi://Shell';
import St from 'gi://St';

import { Extension } from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

const PANEL_STYLE_CLASS = 'ib-macos-menubar';

const APP_SHORT_NAMES = {
  'Brave Web Browser': 'Brave',
  'GNOME Terminal': 'Terminal',
  'Files': 'Finder',
  'Nautilus': 'Finder',
  'VLC media player': 'VLC',
};

export default class IBMacOSMenuBarExtension extends Extension {
  enable() {
    this._buttons = [];
    this._menuSignals = [];
    this._reordering = false;
    this._origIndicatorOrder = null;
    this._origDateMenuIndex = null;
    this._layoutIdleId = null;
    this._spotlightSignalId = null;
    this._controlCenterSignalId = null;
    this._tracker = Shell.WindowTracker.get_default();

    Main.panel.add_style_class_name(PANEL_STYLE_CLASS);

    // 1. Left side: Active App Name (bold) + File / Edit / View / Window / Help
    this._buildLeftMenuBar();

    // 2. Right side: Spotlight Search & Control Center buttons
    this._buildRightButtons();

    // 3. Reorder QuickSettings indicators to macOS order & move Clock to far right
    this._applyRightLayout();

    // Re-apply after startup / whenever rightBox changes
    this._rightBoxSignalId = Main.panel._rightBox.connect('child-added', () => {
      if (this._reordering) return;
      this._scheduleRightLayout();
    });

    // Track focused app & window changes
    this._focusAppId = this._tracker.connect('notify::focus-app', () => this._updateActiveApp());
    this._focusWinId = global.display.connect('notify::focus-window', () => this._updateActiveApp());

    this._updateActiveApp();
    this._scheduleRightLayout();
  }

  disable() {
    if (this._layoutIdleId) {
      GLib.Source.remove(this._layoutIdleId);
      this._layoutIdleId = null;
    }
    if (this._rightBoxSignalId && Main.panel?._rightBox) {
      Main.panel._rightBox.disconnect(this._rightBoxSignalId);
      this._rightBoxSignalId = null;
    }
    if (this._focusAppId && this._tracker) {
      this._tracker.disconnect(this._focusAppId);
      this._focusAppId = null;
    }
    if (this._focusWinId) {
      global.display.disconnect(this._focusWinId);
      this._focusWinId = null;
    }

    // Restore original QuickSettings indicator order
    const indBox = Main.panel?.statusArea?.quickSettings?._indicators;
    if (indBox && this._origIndicatorOrder) {
      const valid = this._origIndicatorOrder.filter(c => c && c.get_parent() === indBox);
      for (let i = 0; i < valid.length; i++) {
        if (i === 0) {
          indBox.set_child_below_sibling(valid[0], null);
        } else {
          indBox.set_child_above_sibling(valid[i], valid[i - 1]);
        }
      }
    }
    this._origIndicatorOrder = null;

    // Restore Clock back to centerBox
    const dateMenu = Main.panel?.statusArea?.dateMenu;
    const container = dateMenu?.container;
    const centerBox = Main.panel?._centerBox;
    if (container && centerBox) {
      const parent = container.get_parent();
      if (parent && parent !== centerBox) {
        parent.remove_child(container);
        if (
          this._origDateMenuIndex !== null &&
          this._origDateMenuIndex >= 0 &&
          this._origDateMenuIndex <= centerBox.get_n_children()
        ) {
          centerBox.insert_child_at_index(container, this._origDateMenuIndex);
        } else {
          centerBox.add_child(container);
        }
      }
    }
    this._origDateMenuIndex = null;

    // Disconnect menu signals
    if (this._menuSignals) {
      for (const { menu, id } of this._menuSignals) {
        menu.disconnect(id);
      }
      this._menuSignals = null;
    }

    // Disconnect and destroy right-side buttons
    if (this._spotlightBtn) {
      if (this._spotlightSignalId) {
        this._spotlightBtn.disconnect(this._spotlightSignalId);
        this._spotlightSignalId = null;
      }
      this._spotlightBtn.destroy();
      this._spotlightBtn = null;
    }
    if (this._controlCenterBtn) {
      if (this._controlCenterSignalId) {
        this._controlCenterBtn.disconnect(this._controlCenterSignalId);
        this._controlCenterSignalId = null;
      }
      this._controlCenterBtn.destroy();
      this._controlCenterBtn = null;
    }

    // Destroy all left-side menu buttons we added
    if (this._buttons) {
      for (const btn of this._buttons) {
        btn.destroy();
      }
    }
    this._buttons = null;

    Main.panel.remove_style_class_name(PANEL_STYLE_CLASS);

    this._appLabel = null;
    this._tracker = null;
    this._reordering = false;
  }

  _getFocusApp() {
    return this._tracker?.focus_app || null;
  }

  _getFocusWindow() {
    return global.display.focus_window || null;
  }

  _formatAppName(app) {
    if (!app) return 'Finder';
    const raw = app.get_name() || 'Finder';
    return APP_SHORT_NAMES[raw] || raw;
  }

  _updateActiveApp() {
    if (!this._appLabel) return;
    this._appLabel.set_text(this._formatAppName(this._getFocusApp()));
  }

  _makeMenuButton(role, text, styleClass, index, populateFn) {
    const btn = new PanelMenu.Button(0.0, role, false);
    btn.add_style_class_name(styleClass);
    const label = new St.Label({
      text,
      y_align: Clutter.ActorAlign.CENTER,
    });
    btn.add_child(label);
    const openSignalId = btn.menu.connect('open-state-changed', (_menu, isOpen) => {
      if (isOpen) {
        btn.menu.removeAll();
        populateFn(btn.menu);
      }
    });
    this._menuSignals.push({ menu: btn.menu, id: openSignalId });
    Main.panel.addToStatusArea(role, btn, index, 'left');
    this._buttons.push(btn);
    return { btn, label };
  }

  _addItem(menu, label, callback, enabled = true) {
    const item = new PopupMenu.PopupMenuItem(label);
    item.setSensitive(enabled);
    if (enabled) {
      item.connect('activate', () => {
        try {
          callback();
        } catch (e) {
          console.error('[iB macOS Menu Bar] Menu action failed:', e);
        }
      });
    }
    menu.addMenuItem(item);
  }

  _buildLeftMenuBar() {
    // Active App Menu (bold)
    const { label } = this._makeMenuButton('ib-macos-app-name', 'Finder', 'macos-app-btn', 1, (menu) => {
      const app = this._getFocusApp();
      const win = this._getFocusWindow();
      const name = this._formatAppName(app);
      this._addItem(menu, `About ${name}`, () => {
        this._launchApp('org.gnome.Settings.desktop');
      });
      menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
      this._addItem(menu, 'System Settings…', () => {
        this._launchApp('org.gnome.Settings.desktop');
      });
      menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
      this._addItem(menu, `Hide ${name}`, () => {
        if (win) win.minimize();
      }, Boolean(win));
      this._addItem(menu, `Quit ${name}`, () => {
        if (app) app.request_quit();
        else if (win) win.delete(global.get_current_time());
      }, Boolean(app || win));
    });
    this._appLabel = label;

    // File
    this._makeMenuButton('ib-macos-menu-file', 'File', 'macos-menu-btn', 2, (menu) => {
      const app = this._getFocusApp();
      const win = this._getFocusWindow();
      this._addItem(menu, 'New Window', () => {
        if (app && app.can_open_new_window()) app.open_new_window(-1);
        else this._launchApp('org.gnome.Nautilus.desktop');
      }, Boolean(!app || app.can_open_new_window()));
      this._addItem(menu, 'Open Files (Finder)', () => {
        this._launchApp('org.gnome.Nautilus.desktop');
      });
      menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
      this._addItem(menu, 'Close Window', () => {
        if (win) win.delete(global.get_current_time());
      }, Boolean(win));
    });

    // Edit
    this._makeMenuButton('ib-macos-menu-edit', 'Edit', 'macos-menu-btn', 3, (menu) => {
      this._addItem(menu, 'Take Screenshot', () => {
        Main.screenshotUI?.open();
      });
      menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
      this._addItem(menu, 'Appearance & Settings…', () => {
        this._launchApp('org.gnome.Settings.desktop');
      });
    });

    // View
    this._makeMenuButton('ib-macos-menu-view', 'View', 'macos-menu-btn', 4, (menu) => {
      const win = this._getFocusWindow();
      const isFs = win?.is_fullscreen() || false;
      this._addItem(menu, isFs ? 'Exit Full Screen' : 'Enter Full Screen', () => {
        if (!win) return;
        if (isFs) win.unmake_fullscreen();
        else win.make_fullscreen();
      }, Boolean(win));
      menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
      this._addItem(menu, 'Mission Control (Overview)', () => {
        Main.overview.toggle();
      });
      this._addItem(menu, 'Show Applications', () => {
        Main.overview.showApps();
      });
    });

    // Window
    this._makeMenuButton('ib-macos-menu-window', 'Window', 'macos-menu-btn', 5, (menu) => {
      const win = this._getFocusWindow();
      const isMax = win ? (win.get_maximized() === Meta.MaximizeFlags.BOTH) : false;
      const isAbove = win?.is_above() || false;
      const isSticky = win?.is_on_all_workspaces() || false;
      this._addItem(menu, 'Minimize', () => {
        if (win) win.minimize();
      }, Boolean(win));
      this._addItem(menu, isMax ? 'Restore Size' : 'Zoom (Maximize)', () => {
        if (!win) return;
        if (isMax) win.unmaximize(Meta.MaximizeFlags.BOTH);
        else win.maximize(Meta.MaximizeFlags.BOTH);
      }, Boolean(win));
      menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
      this._addItem(menu, isAbove ? '✓ Keep on Top' : 'Keep on Top', () => {
        if (!win) return;
        if (isAbove) win.unmake_above();
        else win.make_above();
      }, Boolean(win));
      this._addItem(menu, isSticky ? '✓ Show on All Workspaces' : 'Show on All Workspaces', () => {
        if (!win) return;
        if (isSticky) win.unstick();
        else win.stick();
      }, Boolean(win));
    });

    // Help
    this._makeMenuButton('ib-macos-menu-help', 'Help', 'macos-menu-btn', 6, (menu) => {
      this._addItem(menu, 'System Information', () => {
        this._launchApp('org.gnome.Settings.desktop');
      });
      this._addItem(menu, 'System Monitor', () => {
        this._launchApp('org.gnome.SystemMonitor.desktop');
      });
    });
  }

  _launchApp(desktopId) {
    const appSys = Shell.AppSystem.get_default();
    const app = appSys.lookup_app(desktopId);
    if (app) app.activate();
  }

  _loadBundledIcon(filename) {
    const file = this.dir.get_child('icons').get_child(filename);
    return Gio.FileIcon.new(file);
  }

  _buildRightButtons() {
    // Spotlight Search button
    const searchBtn = new PanelMenu.Button(0.0, 'ib-macos-spotlight', true);
    searchBtn.add_style_class_name('macos-icon-btn');
    searchBtn.add_child(new St.Icon({
      gicon: this._loadBundledIcon('spotlight-search-symbolic.svg'),
      style_class: 'system-status-icon',
    }));
    this._spotlightSignalId = searchBtn.connect('button-press-event', () => {
      if (Main.overview.visible) {
        Main.overview.hide();
      } else {
        Main.overview.show();
      }
      return Clutter.EVENT_STOP;
    });
    Main.panel.addToStatusArea('ib-macos-spotlight', searchBtn, 10, 'right');
    this._spotlightBtn = searchBtn;

    // Control Center button
    const ccBtn = new PanelMenu.Button(0.0, 'ib-macos-control-center', true);
    ccBtn.add_style_class_name('macos-icon-btn');
    ccBtn.add_child(new St.Icon({
      gicon: this._loadBundledIcon('control-center-symbolic.svg'),
      style_class: 'system-status-icon',
    }));
    this._controlCenterSignalId = ccBtn.connect('button-press-event', () => {
      const qs = Main.panel?.statusArea?.quickSettings;
      if (qs?.menu) qs.menu.toggle();
      return Clutter.EVENT_STOP;
    });
    Main.panel.addToStatusArea('ib-macos-control-center', ccBtn, 11, 'right');
    this._controlCenterBtn = ccBtn;
  }

  _scheduleRightLayout() {
    if (this._layoutIdleId) GLib.Source.remove(this._layoutIdleId);
    this._layoutIdleId = GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
      this._layoutIdleId = null;
      this._applyRightLayout();
      return GLib.SOURCE_REMOVE;
    });
  }

  _applyRightLayout() {
    this._reordering = true;
    try {
      const rightBox = Main.panel?._rightBox;
      if (!rightBox) return;

      // 1. Reorder QuickSettings internal indicators to macOS order:
      //    [Battery] [Wi-Fi] [Volume] [Bluetooth]
      const qs = Main.panel?.statusArea?.quickSettings;
      const indBox = qs?._indicators;
      if (indBox) {
        if (!this._origIndicatorOrder) {
          this._origIndicatorOrder = indBox.get_children();
        }

        const ordered = [
          qs._system,
          qs._network,
          qs._volumeOutput,
          qs._bluetooth,
        ].filter(c => c && c.get_parent() === indBox);

        for (let i = 0; i < ordered.length; i++) {
          if (i === 0) {
            indBox.set_child_below_sibling(ordered[0], null);
          } else {
            indBox.set_child_above_sibling(ordered[i], ordered[i - 1]);
          }
        }
      }

      // 2. Move Clock (dateMenu) to rightBox
      const dateMenu = Main.panel?.statusArea?.dateMenu;
      const dateContainer = dateMenu?.container;
      if (dateContainer) {
        const parent = dateContainer.get_parent();
        if (parent && parent !== rightBox) {
          if (this._origDateMenuIndex === null && parent === Main.panel?._centerBox) {
            this._origDateMenuIndex = parent.get_children().indexOf(dateContainer);
          }
          parent.remove_child(dateContainer);
          rightBox.add_child(dateContainer);
        }
      }

      // 3. Pin exact macOS far-right order:
      //    ... [QuickSettings: Battery/Wi-Fi/Vol/BT] -> [Search] -> [Control Center] -> [Clock]
      const tail = [
        qs?.container,
        this._spotlightBtn?.container,
        this._controlCenterBtn?.container,
        dateContainer,
      ].filter(c => c && c.get_parent() === rightBox);

      for (const actor of tail) {
        rightBox.set_child_above_sibling(actor, null);
      }
    } finally {
      this._reordering = false;
    }
  }
}
