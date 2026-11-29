#!/bin/sh
# Pointer Picker: puts a style's arrow images over LG's pointer (or puts LG's back), then restarts surface-manager,
# which loads pointer images only when it starts. Run as root (Homebrew Channel exec).  usage: apply.sh <style id|original>
APP=$(dirname "$0")
IM=/media/developer/cursor/im
case "$1" in ''|*[!a-z]*) echo "bad style name"; exit 1 ;; esac

if [ "$1" = original ]; then
  grep -q ' /usr/share/im ' /proc/mounts && umount /usr/share/im
else
  D=$APP/styles/$1
  [ -f "$D/manifest.txt" ] || { echo "no style $1"; exit 1; }
  if [ ! -d $IM ]; then # first time: a writable copy of LG's pointer folder (LG's own is read-only)
    grep -q ' /usr/share/im ' /proc/mounts && umount /usr/share/im
    mkdir -p /media/developer/cursor && cp -a /usr/share/im $IM || { echo "copy failed"; exit 1; }
  fi
  # one process for all ~1000 copies (a cp each took ~19 s)
  node -e 'const fs=require("fs"),[d,im]=process.argv.slice(1);
    for(const l of fs.readFileSync(d+"/manifest.txt","utf8").split("\n")){const[h,n]=l.split(" ");if(n)fs.copyFileSync(d+"/"+h+".png",im+"/"+n)}' "$D" "$IM" \
    || { echo "copy failed"; exit 1; }
  grep -q ' /usr/share/im ' /proc/mounts || mount --bind $IM /usr/share/im || { echo "mount failed"; exit 1; }
fi
echo "$1" > /media/developer/cursor/current
# after this script has answered: the screen blinks for a few seconds
(sleep 1; systemctl restart surface-manager-daemon.service) > /dev/null 2>&1 &
echo ok
