#!/bin/bash
# Emulador com KVM no runner do GitHub. $1: API; $2: imagem (google_apis). Nada aqui espera para sempre.
set -x
echo 'KERNEL=="kvm", GROUP="kvm", MODE="0666", OPTIONS+="static_node=kvm"' | sudo tee /etc/udev/rules.d/99-kvm4all.rules
sudo udevadm control --reload-rules; sudo udevadm trigger --name-match=kvm; sleep 1; ls -l /dev/kvm
export PATH=$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/emulator:$ANDROID_HOME/platform-tools:$PATH
export ANDROID_USER_HOME=$HOME/.android ANDROID_AVD_HOME=$HOME/.android/avd; mkdir -p $ANDROID_AVD_HOME
IMG="system-images;android-$1;${2:-google_apis};x86_64"
case "$1" in 37*) timeout 100 sdkmanager --list 2>/dev/null | grep -o 'system-images;android-37[^ ]*' | sort -u | tee /tmp/imgs.txt; IMG=$(grep 'google_apis.*x86_64' /tmp/imgs.txt | grep -v -i "${FORA:-playstore\|beta\|tablet\|-ext}" | tail -1); echo "IMAGEM $IMG";; esac
(yes 2>/dev/null | timeout 300 sdkmanager --install emulator platform-tools "$IMG") > /tmp/sdk.txt 2>&1; tail -c 300 /tmp/sdk.txt
avdmanager list device -c | tr '\n' ' '
echo no | timeout 60 avdmanager create avd -f -n lab -k "$IMG" -d ${APARELHO:-pixel_6}
sed -i 's/^hw.ramSize.*/hw.ramSize=4096/; s/^disk.dataPartition.size.*/disk.dataPartition.size=8G/' $ANDROID_AVD_HOME/lab.avd/config.ini; ls -la $ANDROID_AVD_HOME
emulator -accel-check
nohup setsid emulator -avd lab -no-window -gpu swiftshader_indirect -noaudio -no-boot-anim -no-snapshot -no-metrics -camera-back none -camera-front none -memory 4096 -cores 4 > /tmp/emu.txt 2>&1 < /dev/null &
setsid nohup adb start-server > /tmp/adb.txt 2>&1 < /dev/null; sleep 2 # o servidor do adb não pode segurar a saída deste passo
timeout 120 adb wait-for-device; adb devices
for i in $(seq 1 100); do [ "$(timeout 10 adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = 1 ] && break; pgrep -f "avd lab" >/dev/null || { cat /tmp/emu.txt; exit 0; }; sleep 3; done; echo "ligou em $((i*3)) s"
timeout 30 adb root; sleep 4; timeout 60 adb wait-for-device
for c in "settings put global window_animation_scale 0" "svc power stayon false" "settings put system screen_off_timeout 1800000" "input keyevent 82" "dumpsys battery unplug"; do timeout 30 adb shell "$c"; done
timeout 10 adb devices
tail -15 /tmp/emu.txt
