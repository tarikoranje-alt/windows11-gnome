// Kısa sesler: masaüstünün kendi "olay sesleri" ayarı kapalıysa hiçbiri çalmaz.
import Gio from 'gi://Gio';
import * as MessageTray from 'resource:///org/gnome/shell/ui/messageTray.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {conf} from './win-ortak.js';

const ayar = new Gio.Settings({schema_id: 'org.gnome.desktop.sound'});

export function sesCal(ad) {
    if (ayar.get_boolean('event-sounds'))
        global.display.get_sound_player().play_from_theme(ad, ad, null);
}

// beliren bildirim: uygulama kendi sesini çalmıyorsa
export function bildirimSesi() {
    const b = Main.messageTray._banner?.notification;
    if (!b || !conf.bildirimSesi || b.sound || b.urgency === MessageTray.Urgency.LOW)
        return;
    sesCal(b.urgency === MessageTray.Urgency.CRITICAL ? 'dialog-warning' : 'message-new-instant');
}
