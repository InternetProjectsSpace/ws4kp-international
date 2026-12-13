#!/bin/bash
# Run with sudo. Makes bitcoind yield to the stream. Does NOT restart bitcoind and does not touch bitcoin.conf.
set -e
mkdir -p /etc/systemd/system/bitcoind.service.d
cat > /etc/systemd/system/bitcoind.service.d/lowprio.conf <<'EOF'
[Service]
Nice=19
IOSchedulingClass=idle
CPUWeight=20
IOWeight=10
# optional hard cap so it cannot soak up all idle CPU and heat the Pi (uncomment): 
#CPUQuota=150%
EOF
systemctl daemon-reload
systemctl set-property --runtime bitcoind.service CPUWeight=20 IOWeight=10
echo "drop-in installed; Nice/IO class apply at next bitcoind restart (already applied live to the running process)."
systemctl show bitcoind -p CPUWeight -p IOWeight -p Nice -p IOSchedulingClass
