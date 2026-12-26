import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';

const native = Capacitor.isNativePlatform();
let nextId = Math.floor(Date.now() / 1000) % 1_000_000_000;

/** Grąžina, ar vartotojas leidžia rodyti pranešimus. */
export async function askPermission(): Promise<boolean> {
  try {
    if (native) return (await LocalNotifications.requestPermissions()).display === 'granted';
    return 'Notification' in window && (await Notification.requestPermission()) === 'granted';
  } catch {
    return false;
  }
}

export async function notify(title: string, body: string) {
  try {
    if (native) await LocalNotifications.schedule({ notifications: [{ id: nextId++, title, body }] });
    else if ('Notification' in window && Notification.permission === 'granted') new Notification(title, { body, icon: './img/kapi.webp' });
  } catch (error) {
    console.warn('Pranešimo parodyti nepavyko', error);
  }
}

let audio: AudioContext | undefined;
export function chime() {
  try {
    audio ??= new AudioContext();
    [660, 880].forEach((frequency, i) => {
      const at = audio!.currentTime + i * 0.18;
      const tone = audio!.createOscillator();
      const gain = audio!.createGain();
      tone.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(0.15, at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.5);
      tone.connect(gain).connect(audio!.destination);
      tone.start(at);
      tone.stop(at + 0.5);
    });
  } catch { /* Garsas nebūtinas. */ }
}
