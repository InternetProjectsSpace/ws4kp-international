#!/bin/bash
# Run once as root:  sudo <WEATHERSTAR_DIR>/stream-test/setup-eth1-rtmp-route.sh
# Installs a NetworkManager dispatcher that gives eth1's (USB NIC on the second ISP's LAN) own IPv4 address a private
# route out eth1 (policy table 201, rule priority 201). Only traffic SOURCED from eth1's IP uses it (stream.sh binds just the YouTube
# RTMP push to that IP). The main routing table, eth0/primary-ISP default route and metrics, wlan0 table 200, Tailscale, docker are NOT touched.
# eth1's NM profile (<NM_PROFILE>) has ipv4.never-default=yes, so there is NO default route on eth1 in the main table.
# 2026-12-13 fix: the gateway is ALWAYS validated as a real IPv4 address; the table 201 default is ALWAYS "default via <GW> ..."
# (never a bare "default dev eth1"). Also enables capped persistent journald logs (50 MB) to catch unexplained reboots.
set -e
[ "$(id -u)" = 0 ] || { echo "run with sudo"; exit 1; }
D=/etc/NetworkManager/dispatcher.d/90-eth1-policy-route
cat > $D <<'EOF'
#!/bin/bash
# Installed by setup-eth1-rtmp-route.sh. On eth1 up/DHCP renew: table 201 = default via eth1 for packets sourced from eth1's IP.
IF=eth1; T=201
[ "$1" = "$IF" ] || exit 0
is_ipv4() { [[ "$1" =~ ^([0-9]{1,3}\.){3}[0-9]{1,3}$ ]] || return 1; local IFS=. o; for o in $1; do [ "$o" -le 255 ] || return 1; done; [ "$1" != 0.0.0.0 ]; }
clear_rules() { ip rule show | awk -v t="lookup $T" 'index($0,t){sub(/:.*/,""); print $1}' | while read -r p; do ip rule del priority "$p" 2>/dev/null; done; ip route flush table $T 2>/dev/null; }
case "$2" in
  up|dhcp4-change|reapply)
    IP=$(ip -4 -o addr show dev $IF scope global | awk '{print $4}' | cut -d/ -f1 | head -1)
    SUBNET=$(ip -4 route show dev $IF proto kernel scope link | awk '{print $1; exit}')
    [ -n "$IP" ] && [ -n "$SUBNET" ] || exit 0
    GW=""
    for cand in "${IP4_GATEWAY:-}" "$(nmcli -g IP4.GATEWAY device show "$IF" 2>/dev/null | head -1)" "$(echo "${DHCP4_ROUTERS:-}" | awk '{print $1}')"; do
      if is_ipv4 "$cand"; then GW=$cand; break; fi
    done
    if [ -z "$GW" ]; then
      # last resort: .1 of eth1's own subnet (second-ISP router = <ISP2_ROUTER_IP>)
      GW="${SUBNET%%/*}"; GW="${GW%.*}.1"
      is_ipv4 "$GW" || exit 0
    fi
    clear_rules
    ip route replace "$SUBNET" dev "$IF" src "$IP" table "$T"
    ip route replace default via "$GW" dev "$IF" src "$IP" table "$T"
    ip rule add priority "$T" from "$IP/32" lookup "$T"
    ;;
  down|pre-down) clear_rules ;;
esac
exit 0
EOF
chown root:root $D; chmod 755 $D
systemctl is-active -q NetworkManager-dispatcher || systemctl start NetworkManager-dispatcher
$D eth1 up
# persistent journald, capped at 50 MB (journal was RAM-only, so reboot causes were lost)
mkdir -p /etc/systemd/journald.conf.d /var/log/journal
printf '[Journal]\nStorage=persistent\nSystemMaxUse=50M\nRuntimeMaxUse=20M\n' > /etc/systemd/journald.conf.d/persistent.conf
systemctl restart systemd-journald || true
echo "--- ip rule | grep 201"; ip rule show | grep 201
echo "--- ip route show table 201 (must say 'default via <ISP2_ROUTER_IP> dev eth1')"; ip route show table 201
echo "--- default routes (eth0 must still be metric 100 / preferred):"; ip -4 route show default
echo "--- journald:"; journalctl --disk-usage 2>/dev/null
echo "Done. Now: systemctl --user unset-environment RTMP_IFACE; systemctl --user restart weatherstar-youtube"
