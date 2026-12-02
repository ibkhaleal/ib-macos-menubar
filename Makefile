UUID = ib-macos-menubar@ibkhaleal.github.io
ZIP  = $(UUID).shell-extension.zip

.PHONY: pack install uninstall clean

pack:
	gnome-extensions pack --force \
		--extra-source=icons \
		--extra-source=LICENSE \
		--out-dir=.

install: pack
	gnome-extensions install --force $(ZIP)
	@echo "Installed $(UUID). Log out/in (Wayland) or restart GNOME Shell (X11), then run:"
	@echo "  gnome-extensions enable $(UUID)"

uninstall:
	gnome-extensions uninstall $(UUID)

clean:
	rm -f $(ZIP)
