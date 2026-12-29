// Windows açılır panelleri: üç sütunlu Hızlı Ayarlar (yazı kutunun altında, sürgüler ve
// pil altta), üstte bildirimler altta takvim, sağ altta beliren bildirimler.
// GNOME'un kendi öğeleri yerinden sökülmez, yalnızca yeniden dizilir; destroy() geri alır.
import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import Meta from 'gi://Meta';
import Pango from 'gi://Pango';
import St from 'gi://St';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {QuickToggle, QuickMenuToggle, QuickSlider} from 'resource:///org/gnome/shell/ui/quickSettings.js';

import {mod} from './win-ortak.js';


export class Paneller {
    constructor(zil) {
        this._zil = zil;
        this._sutun = mod.on ? 4 : 3;
        this._sarili = new Map();
        const qs = Main.panel.statusArea.quickSettings;
        this._grid = qs.menu._grid;
        this._lm = this._grid.layout_manager;
        this._eskiSutun = this._lm.nColumns;
        this._eskiSira = this._grid.get_children();
        this._genis = new Set();
        this._kutu = qs.menu.box;
        this._kutu.add_style_class_name('win-hizli');
        this._lm.nColumns = this._sutun;
        this._addId = this._grid.connect('child-added', () => this._sonra());
        this._duzenle();

        this._dm = Main.panel.statusArea.dateMenu;
        this._alan = this._dm._messageList.get_parent();
        this._alan.orientation = Clutter.Orientation.VERTICAL;
        this._dm.menu.box.add_style_class_name('win-takvim');

        // büyük saat + tarih; Windows 10'da takvim ile bildirimler ayrı açılır
        if (mod.on) {
            this._dm.menu.box.add_style_class_name('w10');
            this._kutu.add_style_class_name('w10');
            this._saat = new St.BoxLayout({orientation: Clutter.Orientation.VERTICAL, style_class: 'win-buyuk-saat'});
            this._saatY = new St.Label({style_class: 'win-buyuk-saat-y'});
            this._tarihY = new St.Label({style_class: 'win-buyuk-tarih'});
            this._saat.add_child(this._saatY);
            this._saat.add_child(this._tarihY);
            this._alan.insert_child_at_index(this._saat, 0);
            this._dm._date.hide();
            this._gorunurluk(false);
        }
        this._bildirimBasi();
        this._menuId = this._dm.menu.connect('open-state-changed', (m, acik) => {
            if (acik)
                this._bosKutular();
            if (acik && mod.on)
                this._saniye();
            else if (!acik)
                this._zil.remove_style_pseudo_class('checked');
            if (!acik && this._sn) {
                GLib.source_remove(this._sn);
                this._sn = 0;
            }
        });
        // saate tıklanınca takvim (bildirimler() kendisi ayarlar)
        this._basId = mod.on ? this._dm.connect('captured-event', (a, ev) => {
            if (ev.type() === Clutter.EventType.BUTTON_PRESS && !this._dm.menu.isOpen)
                this._gorunurluk(false);
            return Clutter.EVENT_PROPAGATE;
        }) : 0;

        const mt = Main.messageTray;
        this._bin = mt._bannerBin;
        this._eskiHiza = mt.bannerAlignment;
        mt.bannerAlignment = Clutter.ActorAlign.END;
        this._bin.y_align = Clutter.ActorAlign.END;
        this._bin.add_style_class_name('win-bildirim');
        this._binId = this._bin.connect('child-added', () => this._kaydir());
    }

    // üstte "Bildirimler" + "Tümünü temizle"; takvimde boş saat/hava kutuları görünmez
    _bildirimBasi() {
        const ml = this._dm._messageList;
        const satir = this._satir = ml._clearButton.get_parent();
        const kutu = satir.get_parent();
        this._bas = new St.Label({text: 'Bildirimler', style_class: 'win-bildirim-bas', x_expand: true, y_align: Clutter.ActorAlign.CENTER});
        satir.insert_child_at_index(this._bas, 0);
        kutu.set_child_at_index(satir, 0);
        const t = ml._clearButton;
        this._temizle = [t.label, t.x_align, t.x_expand];
        t.set({label: 'Tümünü temizle', x_align: Clutter.ActorAlign.END, x_expand: false});
        this._bosYazi = ml._placeholder._label?.text;
        ml._placeholder._label?.set({text: 'Yeni bildirim yok'});
        this._gizle = new Set();
        this._bosKutular();
    }

    // (saat/hava uygulamaları geç yüklenir: her açılışta bakılır)
    _bosKutular() {
        const {_clocksItem: s, _weatherItem: h} = this._dm;
        for (const [a, bos] of [[s, !s?._locations?.length], [h, !h?._weatherClient?.hasLocation]]) {
            if (a?.visible && bos) {
                a.hide();
                this._gizle.add(a);
            }
        }
    }

    _gorunurluk(bildirim) {
        this._dm._messageList.visible = bildirim;
        this._dm._calendar.get_parent().visible = !bildirim;
        this._saat.visible = !bildirim;
    }

    // Başlat açıkken saate basılınca (olay buraya gelmez)
    takvimeGec(btn) {
        if (mod.on && btn === this._dm && !this._dm.menu.isOpen)
            this._gorunurluk(false);
    }

    _saniye() {
        const yaz = () => {
            const t = GLib.DateTime.new_now_local();
            this._saatY.text = t.format('%H:%M:%S');
            this._tarihY.text = t.format('%-d %B %Y %A');
            return GLib.SOURCE_CONTINUE;
        };
        yaz();
        this._sn ||= GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 1, yaz);
    }

    // görev çubuğundaki bildirim düğmesi
    bildirimler() {
        const m = this._dm.menu;
        if (m.isOpen) {
            m.close();
            return;
        }
        if (mod.on)
            this._gorunurluk(true);
        this._zil.add_style_pseudo_class('checked');
        m.open();
    }

    _later(fn) {
        global.compositor.get_laters().add(Meta.LaterType.BEFORE_REDRAW, () => {
            if (!this._bitti)
                fn();
            return false;
        });
    }

    // bildirim sağdan kayarak gelsin
    _kaydir() {
        this._later(() => {
            this._bin.translation_x = 390;
            this._bin.ease({translation_x: 0, duration: 320, mode: Clutter.AnimationMode.EASE_OUT_QUINT,
                onStopped: () => (this._bin.translation_x = 0)});
        });
    }

    _sonra() {
        if (this._bekle)
            return;
        this._bekle = true;
        this._later(() => {
            this._bekle = false;
            this._duzenle();
        });
    }

    _span(item, v) {
        if (v === undefined)
            return this._lm.get_child_meta(this._grid, item).columnSpan;
        this._lm.child_set_property(this._grid, item, 'column-span', v);
        return v;
    }

    _duzenle() {
        const items = this._grid.get_children().filter(c => c !== this._lm._overlay);
        for (const it of items) {
            const genis = it instanceof QuickSlider || this._span(it) > 1;
            if (genis && !this._genis.has(it)) {
                this._genis.add(it);
                it.connect('destroy', () => this._genis?.delete(it));
                it._winSpan = this._span(it);
                this._span(it, this._sutun);
            } else if (!genis) {
                this._sar(it);
            }
        }
        const sira = it => it.has_style_class_name?.('quick-settings-system-item') ? 3
            : it instanceof QuickSlider ? 1 : this._genis.has(it) ? 2 : 0;
        const son = this._grid.get_children().length - 1;
        // her öğeyi sırayla sona taşı → kararlı sıralama
        for (const it of items.map((o, i) => [sira(o), i, o]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(a => a[2]))
            this._grid.set_child_at_index(it, son);
    }

    _sar(it) {
        if (this._sarili.has(it) || !it._box || !(it instanceof QuickToggle || it instanceof QuickMenuToggle))
            return;
        const ic = it instanceof QuickMenuToggle ? it._box.get_first_child() : it;
        const yaziKutu = ic._title.get_parent();
        const kutu = it._box;
        const v = new St.BoxLayout({orientation: Clutter.Orientation.VERTICAL, x_expand: true, style_class: 'win-ha'});
        const ad = new St.Label({style_class: 'win-ha-ad', x_align: Clutter.ActorAlign.CENTER});
        ad.clutter_text.ellipsize = Pango.EllipsizeMode.END;
        // Wi-Fi: Windows gibi ağın adı görünür
        const wifi = /wireless/i.test(it.constructor.name) || /wireless/i.test(GObject.type_name(it.constructor.$gtype) ?? '');
        const yaz = () => (ad.text = (wifi && it.checked && it.subtitle) || it.title || '');
        yaz();
        const ids = ['title', 'subtitle', 'checked'].map(p => it.connect(`notify::${p}`, yaz));
        yaziKutu.hide();
        ic._icon.x_expand = true;
        ic._icon.x_align = Clutter.ActorAlign.CENTER;
        it.set_child(null);
        v.add_child(kutu);
        v.add_child(ad);
        it.set_child(v);
        kutu.add_style_class_name('win-ha-kutu');
        it.add_style_class_name('win-ha-oge');
        const duz = ic === it;
        if (duz) {
            it.remove_style_class_name('quick-toggle');
            it.remove_style_class_name('button');
            it.add_style_class_name('win-ha-duz');
        }
        ids.push(it.connect('destroy', () => this._sarili.delete(it)));
        this._sarili.set(it, () => {
            ids.forEach(id => it.disconnect(id));
            it.set_child(null);
            v.remove_child(kutu);
            it.set_child(kutu);
            v.destroy();
            kutu.remove_style_class_name('win-ha-kutu');
            it.remove_style_class_name('win-ha-oge');
            if (duz) {
                it.remove_style_class_name('win-ha-duz');
                it.add_style_class_name('quick-toggle');
                it.add_style_class_name('button');
            }
            ic._icon.x_expand = false;
            ic._icon.x_align = Clutter.ActorAlign.FILL;
            yaziKutu.show();
        });
    }

    destroy() {
        this._bitti = true;
        this._grid.disconnect(this._addId);
        for (const geri of [...this._sarili.values()])
            geri();
        this._sarili.clear();
        const now = this._grid.get_children();
        for (const it of this._genis)
            if (now.includes(it))
                this._span(it, it._winSpan);
        this._genis = null;
        this._lm.nColumns = this._eskiSutun;
        this._eskiSira.filter(c => now.includes(c)).forEach((c, i) => this._grid.set_child_at_index(c, i));
        this._kutu.remove_style_class_name('win-hizli');

        this._dm.menu.disconnect(this._menuId);
        if (this._sn)
            GLib.source_remove(this._sn);
        if (this._basId)
            this._dm.disconnect(this._basId);
        if (this._saat) {
            this._saat.destroy();
            this._dm._date.show();
            this._dm._messageList.visible = Main.sessionMode.hasNotifications && !Main.sessionMode.isGreeter;
            this._dm._calendar.get_parent().visible = true;
            this._dm.menu.box.remove_style_class_name('w10');
            this._kutu.remove_style_class_name('w10');
        }
        const ml = this._dm._messageList;
        this._bas.destroy();
        this._satir.get_parent().set_child_at_index(this._satir, 1);
        const [label, x_align, x_expand] = this._temizle;
        ml._clearButton.set({label, x_align, x_expand});
        ml._placeholder._label?.set({text: this._bosYazi});
        this._gizle.forEach(a => a.show());
        this._alan.orientation = Clutter.Orientation.HORIZONTAL;
        this._dm.menu.box.remove_style_class_name('win-takvim');

        this._bin.disconnect(this._binId);
        this._bin.translation_x = 0;
        this._bin.y_align = Clutter.ActorAlign.START;
        this._bin.remove_style_class_name('win-bildirim');
        Main.messageTray.bannerAlignment = this._eskiHiza;
    }
}
