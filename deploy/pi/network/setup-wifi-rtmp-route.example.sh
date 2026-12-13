#!/bin/bash
# Run once as root:  sudo <WEATHERSTAR_DIR>/stream-test/setup-wifi-rtmp-route.sh
# Installs a NetworkManager dispatcher that gives wlan0's own IPv4 address a private route out wlan0 (policy table 200).
# Only traffic SOURCED from wlan0's IP uses it (stream.sh binds just the YouTube RTMP push to that IP). The main routing table,
# eth0/primary-ISP default route and metrics, Plex, Tailscale and docker are NOT touched.
set -e
[ "$(id -u)" = 0 ] || { echo "run with sudo"; exit 1; }
D=/etc/NetworkManager/dispatcher.d/90-wlan0-policy-route
cat > $D <<'EOF'
#!/bin/bash
# Installed by setup-wifi-rtmp-route.sh. On wlan0 up/DHCP renew: table 200 = default via wlan0 for packets sourced from wlan0's IP.
IF=wlan0; T=200
[ "$1" = "$IF" ] || exit 0
clear_rules() { ip rule show | awk -v t="lookup $T" 'index($0,t){sub(/:.*/,""); print $1}' | while read -r p; do ip rule del priority "$p" 2>/dev/null; done; ip route flush table $T 2>/dev/null; }
case "$2" in
  up|dhcp4-change|reapply)
    IP=$(ip -4 -o addr show dev $IF scope global | awk '{print $4}' | cut -d/ -f1 | head -1)
    SUBNET=$(ip -4 route show dev $IF proto kernel scope link | awk '{print $1; exit}')
    GW=${IP4_GATEWAY:-$(ip -4 route show default dev $IF | awk '{print $3; exit}')}
    [ -n "$IP" ] && [ -n "$GW" ] && [ -n "$SUBNET" ] || exit 0
    clear_rules
    ip route replace "$SUBNET" dev $IF src "$IP" table $T
    ip route replace default via "$GW" dev $IF table $T
    ip rule add from "$IP/32" table $T priority 200
    ;;
  down|pre-down) clear_rules ;;
esac
exit 0
EOF
chown root:root $D; chmod 755 $D
systemctl is-active -q NetworkManager-dispatcher || systemctl start NetworkManager-dispatcher
$D wlan0 up
echo "--- ip rule | grep 200"; ip rule show | grep 200
echo "--- ip route show table 200"; ip route show table 200
echo "--- default routes (eth0 must still be metric 100 / preferred):"; ip -4 route show default
echo "Done. Now: systemctl --user restart weatherstar-youtube"
