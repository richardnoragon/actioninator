Actioninator 0.1.0-dev.1 — Linux x86_64 development preview

This is a Docker + X11/XWayland developer/test package, not a certified installer.
Run ./launch.sh in an X11/XWayland desktop session. Docker, xauth and flock are required.
The launcher uses an isolated profile under ~/.local/share/actioninator-prealpha/profile.
ACTIONINATOR_PREALPHA_PROFILE overrides that location. Older action-inator/core-inator
pre-alpha profiles are reused only when the new profile does not exist.
Run ./install.sh to verify checksums and add an application-menu shortcut.

Project code: GPL-3.0-only; see LICENSE.md. The matching working-tree project sources,
lockfiles and build instructions are in corresponding-source.tar.gz. Runtime system
packages retain their respective licenses and notices in the Docker image.

All verification results belong to this packaged source snapshot. A package is created
only after the native verification gate passes; historical source reports are not reused.
