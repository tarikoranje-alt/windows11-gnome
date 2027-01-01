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
import {cev, yuzde} from './dil.js';
import {Karistirici} from './karistirici.js';
import {Odak} from './odak.js';
import {bildirimSesi} from './sesler.js';

// öğenin sınıfı (GNOME'un kendi adı) → Windows'taki ad
const turu = it => `${it.constructor.name} ${GObject.type_name(it.constructor.$gtype) ?? ''}`;
const ADLAR = [[/Wireless/, 'Wi-Fi'], [/Wired/, 'Kablolu ağ'], [/Modem/, 'Mobil ağ'], [/Vpn/, 'VPN'], [/NMBluetooth|BluetoothToggle/, 'Bluetooth'],
    [/PowerProfiles/, 'Güç modu'], [/NightLight/, 'Gece ışığı'], [/DarkMode/, 'Koyu tema'], [/DoNotDisturb/, 'Rahatsız etmeyin'],
    [/KeyboardBrightness/, 'Klavye ışığı'], [/Rfkill/, 'Uçak modu'], [/Rotation/, 'Otomatik döndür'], [/OutputStream/, 'Ses çıkışı'], [/InputStream/, 'Ses girişi']];

export class Paneller {
    constructor(zil, ipucu) {
        this._zil = zil;
        this._ipucu = ipucu;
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
        this._sayfalar = new Map();
        this._topuzlar = new Map();
        this._duzenle();
        if (!mod.on) {
            // sayfa açılınca arkası kararmaz: zaten yerini sayfa alır
            qs.menu._setDimmed = () => {};
        }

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
        this.odak = new Odak(this._dm._calendar.get_parent());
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
        this._binId = this._bin.connect('child-added', () => {
            this._kaydir();
            bildirimSesi();
        });
    }

    // üstte "Bildirimler" + "Tümünü temizle"; takvimde boş saat/hava kutuları görünmez
    _bildirimBasi() {
        const ml = this._dm._messageList;
        const satir = this._satir = ml._clearButton.get_parent();
        const kutu = satir.get_parent();
        this._satirYeri = kutu.get_children().indexOf(satir);
        this._bas = new St.Label({text: cev('Bildirimler'), style_class: 'win-bildirim-bas', x_expand: true, y_align: Clutter.ActorAlign.CENTER});
        satir.insert_child_at_index(this._bas, 0);
        kutu.set_child_at_index(satir, 0);
        const t = ml._clearButton;
        this._temizle = [t.label, t.x_align, t.x_expand];
        t.set({label: cev('Tümünü temizle'), x_align: Clutter.ActorAlign.END, x_expand: false});
        this._bosYazi = ml._placeholder._label?.text;
        // GNOME 46-47: "Rahatsız Etme" yazısı bu dar başlığa sığmaz, yerine simgesi
        const yazi = ml._dndButton?.label_actor;
        if (yazi?.get_parent() === satir) {
            yazi.hide();
            this._dndSimge = new St.Icon({icon_name: 'notifications-disabled-symbolic', icon_size: 16, y_align: Clutter.ActorAlign.CENTER});
            satir.insert_child_below(this._dndSimge, ml._dndButton);
        }
        ml._placeholder._label?.set({text: cev('Yeni bildirim yok')});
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
            } else if (a && !bos && this._gizle.delete(a)) {
                a.show();       // bu arada şehir eklenmiş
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

    // gecerli(): öğe bu arada kalkmış olabilir (ağ, ses aygıtı çıkarılınca düğmesi de gider)
    _later(fn, gecerli = null) {
        global.compositor.get_laters().add(Meta.LaterType.BEFORE_REDRAW, () => {
            if (!this._bitti && (!gecerli || gecerli()))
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
        if (!mod.on)
            items.forEach(it => {
                this._sayfaYap(it);
                this._topuz(it);
            });
        const sira = it => it.has_style_class_name?.('quick-settings-system-item') ? 3
            : it instanceof QuickSlider ? 1 : this._genis.has(it) ? 2 : 0;
        const son = this._grid.get_children().length - 1;
        // her öğeyi sırayla sona taşı → kararlı sıralama
        for (const it of items.map((o, i) => [sira(o), i, o]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(a => a[2]))
            this._grid.set_child_at_index(it, son);
        // GNOME öğelerini açılışta sonradan ekler: hazır olunca bir kez kurulur
        if (!mod.on) {
            this._altSerit();
            this._ipucuKur();
        }
        const ses = this._grid.get_children().find(i => /OutputStream/.test(turu(i)));
        if (ses && !this._karis)
            this._karis = new Karistirici(ses);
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
        // Windows'taki adlar; Wi-Fi'da ağın adı görünür
        const tur = turu(it), bizim = ADLAR.find(([k]) => k.test(tur))?.[1];
        const yaz = () => (ad.text = (/Wireless/.test(tur) && it.checked && it.subtitle) || (bizim ? cev(bizim) : it.title) || '');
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

    // Windows'ta ok, bölümü araya sokmaz: panelin yerine geri düğmeli bir sayfa kayarak gelir.
    // Menünün kendisi GNOME'un; yalnızca yeri, boyu ve başlığı değişir.
    _sayfaYap(it) {
        const m = it.menu;
        if (!m?.actor || !m._header || this._sayfalar.has(it))
            return;
        const kisit = m.actor.get_constraints().find(c => c instanceof Clutter.BindConstraint);
        const kutucuk = this._lm._overlay, kutucukKisit = kutucuk?.get_constraints()[0];
        if (!kisit || !kutucukKisit)
            return;
        kisit.enabled = false;
        const geri = new St.Button({style_class: 'win-geri', can_focus: true, y_align: Clutter.ActorAlign.CENTER,
            child: new St.Icon({icon_name: 'win-geri-symbolic', icon_size: 16})});
        geri.connect('clicked', () => m.close(true));
        // başlık satırı: ← ad (GNOME'un başlığı, yanındaki dönen simgesiyle birlikte sağına geçer)
        const ust = new St.BoxLayout({style_class: 'win-sayfa-ust', x_expand: true, y_expand: false});
        ust.add_child(geri);
        m.box.remove_child(m._header);
        ust.add_child(m._header);
        m.box.insert_child_at_index(ust, 0);
        m._header.set({x_expand: true, y_align: Clutter.ActorAlign.CENTER});
        m._headerIcon.hide();
        m.box.y_align = Clutter.ActorAlign.FILL;
        m.actor.add_style_class_name('win-sayfa');
        const bizim = ADLAR.find(([k]) => k.test(turu(it)))?.[1];
        // panel yalnız sayfa ızgaradan uzunsa büyür; ekran boyunu hiçbir durumda aşamaz
        let taban = 0, ek = 0;
        const boy = () => {
            if (!m.isOpen || this._bitti || !taban)
                return;
            const [, h] = m.box.get_preferred_height(this._grid.width);
            const yeni = Math.round(Math.max(0, Math.min(Main.layoutManager.primaryMonitor.height * 0.8, h) - taban));
            if (yeni !== ek)
                kutucuk.height = ek = yeni;
        };
        const ids = [m.connect('open-state-changed', (o, acik) => {
            if (acik) {
                this._katmanYeri();
                kutucukKisit.enabled = false;
                kutucuk.height = ek = 0;
                taban = Math.ceil(this._grid.get_preferred_height(this._grid.width)[1]);
                m.box.min_height = taban;
                if (bizim)
                    m._headerTitle.text = cev(bizim);
                this._kutu.add_style_class_name('sayfada');
                this._grid.ease({opacity: 0, translation_x: -40, duration: 120, mode: Clutter.AnimationMode.EASE_OUT_QUAD});
                m.actor.translation_x = 60;
                m.actor.ease_property('translation-x', 0, {duration: 260, mode: Clutter.AnimationMode.EASE_OUT_QUINT});
                boy();
                geri.grab_key_focus();
            } else {
                this._kutu.remove_style_class_name('sayfada');
                kutucuk.height = ek = 0;
                this._grid.ease({opacity: 255, translation_x: 0, duration: 200, mode: Clutter.AnimationMode.EASE_OUT_QUAD});
            }
        }), m.connect('menu-closed', () => m.box.set({min_height_set: false}))];
        const kutuId = m.box.connect('notify::height', () => this._later(boy, () => this._sayfalar.has(it)));
        const yok = it.connect('destroy', () => this._sayfalar.delete(it));
        this._sayfalar.set(it, () => {
            m.close(false);         // işleyiciler sökülmeden: açık sayfanın bıraktıklarını onlar toplar
            this._kutu.remove_style_class_name('sayfada');
            kutucuk.height = 0;
            it.disconnect(yok);
            ids.forEach(id => m.disconnect(id));
            m.box.disconnect(kutuId);
            m.box.set({min_height_set: false});
            m.actor.remove_all_transitions();
            m.actor.set({translation_x: 0, height: 0});
            m.actor.remove_style_class_name('win-sayfa');
            ust.remove_child(m._header);
            m.box.insert_child_at_index(m._header, 0);
            m._header.set({x_expand: false, y_align: Clutter.ActorAlign.FILL});
            ust.destroy();
            m._headerIcon.show();
            kisit.enabled = true;
            kutucukKisit.enabled = true;
            this._grid.remove_all_transitions();
            this._grid.set({opacity: 255, translation_x: 0});
        });
    }

    // menülerin durduğu katman ızgarayla üst üste gelsin (GNOME 48 bunu bazen eski ölçüyle bırakıyor)
    _katmanYeri() {
        const katman = Main.panel.statusArea.quickSettings.menu._overlay;
        const [gx, gy] = this._grid.get_transformed_position(), [kx, ky] = katman.get_transformed_position();
        for (const c of katman.get_constraints()) {
            const fark = c.coordinate === Clutter.BindCoordinate.X ? gx - this._grid.translation_x - kx
                : c.coordinate === Clutter.BindCoordinate.Y ? gy - ky : 0;
            if (Number.isFinite(fark) && Math.abs(fark) > 0.5)
                c.offset += Math.round(fark);
        }
    }

    // alttaki şerit: solda pil, sağda ekran alıntısı ve ayarlar. Kilitle ve Kapat, Windows'taki gibi
    // Başlat'ta; kilit ekranında Başlat olmadığından orada görünür kalırlar.
    _altSerit() {
        const sis = Main.panel.statusArea.quickSettings._system, s = sis?._systemItem;
        if (!s?._powerToggle || this._altGeri)
            return;
        const dugme = s.child.get_children().filter(b => /ShutdownItem|LockItem/.test(turu(b)));
        const gizle = () => dugme.forEach(b => {
            if (b.visible && !Main.sessionMode.isLocked) {
                b.hide();
                b._winGizli = true;
            } else if (b._winGizli && Main.sessionMode.isLocked) {
                b._winGizli = false;
                b.show();
            }
        });
        const ids = dugme.map(b => [b, b.connect('notify::visible', () => this._later(gizle, () => !!this._altGeri))]);
        ids.push([Main.sessionMode, Main.sessionMode.connect('updated', gizle)]);
        // pilsiz bilgisayarda düğmeler yine sağda durur, tepside güç simgesi görünmez
        const bosluk = s._desktopSpacer, boslukYeri = s.child.get_children().indexOf(bosluk);
        if (boslukYeri >= 0)
            s.child.set_child_at_index(bosluk, 0);
        const pil = () => sis._indicator && (sis._indicator.visible = s._powerToggle.visible || Main.sessionMode.isLocked);
        ids.push([s._powerToggle, s._powerToggle.connect('notify::visible', pil)]);
        ids.push([Main.sessionMode, Main.sessionMode.connect('updated', pil)]);
        // panelin dibine kadar inen koyuca bölüm: sıfır boylu bir çocuğun taşan parçası, düzeni etkilemez
        const tasiyici = new St.Widget({height: 0});
        tasiyici.add_child(new St.Widget({style_class: 'win-alt-serit', x: -24, y: -48, width: 360, height: 48}));
        this._kutu.add_child(tasiyici);
        gizle();
        pil();
        this._altGeri = () => {
            tasiyici.destroy();
            ids.forEach(([o, id]) => o.disconnect(id));
            for (const b of dugme) {
                if (b._winGizli)
                    b.show();
                delete b._winGizli;
            }
            if (boslukYeri >= 0)
                s.child.set_child_at_index(bosluk, boslukYeri);
            sis._indicator?.show();
        };
    }

    // Windows sürgüsü: beyaz halkanın içinde vurgu renginde nokta, üstüne gelince büyür
    _topuz(it) {
        const sl = it.slider;
        if (!sl || this._topuzlar.has(it))
            return;
        // Slider kendi çocuklarını çizmez: ikisi ortak bir kutuya girer, topuz üstte durur
        const yuva = sl.get_parent(), kap = new St.Widget({layout_manager: new Clutter.BinLayout(), x_expand: true, y_align: Clutter.ActorAlign.CENTER});
        const t = new St.Widget({style_class: 'win-topuz', width: 20, height: 20, layout_manager: new Clutter.BinLayout(),
            x_align: Clutter.ActorAlign.START, y_align: Clutter.ActorAlign.CENTER, x_expand: true, y_expand: true});
        const ic = new St.Widget({style_class: 'win-topuz-ic', width: 20, height: 20});
        ic.set_pivot_point(0.5, 0.5);
        t.add_child(ic);
        yuva.set_child(null);
        kap.add_child(sl);
        kap.add_child(t);
        yuva.set_child(kap);
        const yer = () => {
            const x = Math.round((sl.width - 20) * Math.max(0, Math.min(1, sl.value / (sl.maximum_value || 1))));
            if (Number.isFinite(x))      // ilk yerleşimden önce genişlik belli değil
                t.translation_x = x;
        };
        const boy = () => {
            const b = sl.has_style_pseudo_class('active') || sl._dragging ? 0.42 : yuva.hover ? 0.62 : 0.5;
            ic.ease({scale_x: b, scale_y: b, duration: 120, mode: Clutter.AnimationMode.EASE_OUT_QUAD});
        };
        yuva.track_hover = true;
        const ids = [...['notify::value', 'notify::maximum-value', 'notify::width'].map(o => sl.connect(o, () => this._later(yer, () => this._topuzlar.has(it)))),
            sl.connect('drag-begin', boy), sl.connect('drag-end', boy)];
        const hid = yuva.connect('notify::hover', boy);
        const yok = it.connect('destroy', () => this._topuzlar.delete(it));
        yer();
        ic.set({scale_x: 0.5, scale_y: 0.5});
        this._topuzlar.set(it, () => {
            it.disconnect(yok);
            ids.forEach(id => sl.disconnect(id));
            yuva.disconnect(hid);
            yuva.track_hover = false;
            kap.remove_child(sl);
            yuva.set_child(sl);
            kap.destroy();
        });
    }

    // tepsideki simgelerin üzerinde bekleyince: ağın adı, ses düzeyi, pil
    _ipucuKur() {
        const qs = Main.panel.statusArea.quickSettings;
        const yaz = {
            _network: () => {
                const [ad] = this._grid.get_children().filter(i => /Wireless|Wired/.test(turu(i)) && i.visible && i.checked).map(i => i.subtitle || i.title);
                return ad ? `${ad}\n${cev('Bağlı')}` : cev('Bağlı değil');
            },
            _volumeOutput: () => {
                const o = qs._volumeOutput._output, st = o?.stream;
                if (!st)
                    return '';
                return st.is_muted ? cev('Ses kapalı') : cev('Ses: {0}', yuzde(100 * st.volume / o._control.get_vol_max_norm()));
            },
            _system: () => {
                const p = qs._system?._systemItem?._powerToggle?._proxy;
                return p?.IsPresent ? cev(p.State === 2 || p.State === 3 ? 'Pil durumu: {0} kaldı' : 'Pil durumu: {0}, prize takılı', yuzde(p.Percentage)) : '';
            },
        };
        this._ipucuIds ??= new Map();
        for (const [k, fn] of Object.entries(yaz)) {
            const a = qs[k];
            if (!a || this._ipucuIds.has(k))
                continue;
            const eski = a.track_hover;
            a.track_hover = true;
            a.add_style_class_name('win-tepsi-oge');
            const id = a.connect('notify::hover', () => {
                let t = '';
                try {
                    t = a.hover && !qs.menu.isOpen ? fn() : '';
                } catch (e) {
                    logError(e, 'Windows11: tepsi ipucu');
                }
                this._ipucu(a, t, !!t);
            });
            this._ipucuIds.set(k, () => {
                a.disconnect(id);
                a.track_hover = eski;
                a.remove_style_class_name('win-tepsi-oge');
            });
        }
    }

    // kalici: görünüm kapanıyor
    destroy(kalici) {
        this._bitti = true;
        this.odak.destroy(kalici);
        this._karis?.destroy();
        this._grid.disconnect(this._addId);
        [...this._sayfalar.values()].forEach(geri => geri());
        this._sayfalar.clear();
        delete Main.panel.statusArea.quickSettings.menu._setDimmed;
        this._ipucuIds?.forEach(geri => geri());
        this._altGeri?.();
        [...this._topuzlar.values()].forEach(geri => geri());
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
        this._satir.get_parent().set_child_at_index(this._satir, this._satirYeri);
        const [label, x_align, x_expand] = this._temizle;
        ml._clearButton.set({label, x_align, x_expand});
        if (this._dndSimge)
            ml._dndButton.label_actor.show();
        this._dndSimge?.destroy();
        this._dndSimge = null;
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
