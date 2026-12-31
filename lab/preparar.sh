#!/bin/bash
# Emulador com KVM no runner do GitHub. $1: API; $2: imagem (google_apis)
set -x
echo 'KERNEL=="kvm", GROUP="kvm", MODE="0666", OPTIONS+="static_node=kvm"' | sudo tee /etc/udev/rules.d/99-kvm4all.rules
sudo udevadm control --reload-rules; sudo udevadm trigger --name-match=kvm
export PATH=$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/emulator:$ANDROID_HOME/platform-tools:$PATH
sdkmanager --list 2>/dev/null | grep -o 'system-images;android-3[4-9][^ ]*x86_64' | sort -u
IMG="system-images;android-$1;${2:-google_apis};x86_64"
yes | sdkmanager --install emulator platform-tools "$IMG" > /tmp/sdk.txt 2>&1; tail -3 /tmp/sdk.txt
echo no | avdmanager create avd -f -n lab -k "$IMG" -d pixel_6
sed -i 's/^hw.ramSize.*/hw.ramSize=4096/; s/^disk.dataPartition.size.*/disk.dataPartition.size=8G/' ~/.android/avd/lab.avd/config.ini
nohup emulator -avd lab -no-window -gpu swiftshader_indirect -noaudio -no-boot-anim -no-snapshot -camera-back none -memory 4096 -cores 4 > /tmp/emu.txt 2>&1 &
timeout 420 adb wait-for-device shell 'while [ -z "$(getprop sys.boot_completed)" ]; do sleep 2; done'
adb root; sleep 3; adb wait-for-device
adb shell settings put global window_animation_scale 0
adb shell svc power stayon false
adb shell settings put system screen_off_timeout 1800000
adb shell input keyevent 82
adb shell dumpsys battery unplug
adb devices
tail -5 /tmp/emu.txt
