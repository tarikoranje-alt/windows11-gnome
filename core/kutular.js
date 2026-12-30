// Kısayollarla açılan küçük pencereler: Çalıştır (Super+R), emoji paneli (Super+nokta),
// pano geçmişi (Super+V) ve güvenlik ekranı (Ctrl+Alt+Delete).
import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import Pango from 'gi://Pango';
import Shell from 'gi://Shell';
import St from 'gi://St';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as History from 'resource:///org/gnome/shell/misc/history.js';
import * as SystemActions from 'resource:///org/gnome/shell/misc/systemActions.js';
import * as Util from 'resource:///org/gnome/shell/misc/util.js';
import {conf, confYaz, gorevYoneticisi, terminalAc, uygAc} from './win-ortak.js';
import {bosAlan} from './cubuk.js';
import {cev, dil} from './dil.js';
import {pano, panodanYapistir, yazdir} from './kisayol.js';

const HERE = GLib.path_get_dirname(GLib.filename_from_uri(import.meta.url)[0]);
const V = Clutter.Orientation.VERTICAL, ORTA = Clutter.ActorAlign.CENTER, AM = Clutter.AnimationMode;
const simge = (icon_name, icon_size = 16) => new St.Icon({icon_name, icon_size, y_align: ORTA});

// Windows'ta Çalıştır'a yazılan adlar
const ac = (ad, ...k) => () => uygAc(k, ad);
const ADLAR = {
    cmd: () => terminalAc(), powershell: () => terminalAc(), pwsh: () => terminalAc(), wt: () => terminalAc(),
    notepad: ac('Not Defteri', 'org.gnome.TextEditor.desktop', 'org.gnome.gedit.desktop'),
    calc: ac('Hesap Makinesi', 'org.gnome.Calculator.desktop'),
    explorer: ac('Dosya Gezgini', 'org.gnome.Nautilus.desktop'),
    taskmgr: gorevYoneticisi, control: ac('Ayarlar', 'org.gnome.Settings.desktop'), 'ms-settings:': ac('Ayarlar', 'org.gnome.Settings.desktop'),
    winver: ac('Sistem', 'gnome-about-panel.desktop', 'gnome-system-panel.desktop'), msinfo32: ac('Sistem', 'gnome-about-panel.desktop', 'gnome-system-panel.desktop'),
    'ncpa.cpl': ac('Ağ Bağlantıları', 'gnome-network-panel.desktop'), 'appwiz.cpl': ac('Yüklü uygulamalar', 'gnome-applications-panel.desktop'),
    'desk.cpl': ac('Görüntü ayarları', 'gnome-display-panel.desktop'), 'mmsys.cpl': ac('Ses', 'gnome-sound-panel.desktop'),
    'powercfg.cpl': ac('Güç Seçenekleri', 'gnome-power-panel.desktop'),
    'diskmgmt.msc': ac('Disk Yönetimi', 'org.gnome.DiskUtility.desktop'), 'eventvwr.msc': ac('Olay Görüntüleyicisi', 'org.gnome.Logs.desktop'),
    eventvwr: ac('Olay Görüntüleyicisi', 'org.gnome.Logs.desktop'), mstsc: ac('Uzak Masaüstü', 'org.gnome.Connections.desktop'),
    charmap: ac('Karakter Eşlem', 'org.gnome.Characters.desktop'),
    snippingtool: () => Main.screenshotUI.open(),
};

export const kutular = Modal => {
    // başlıklı küçük pencere
    class Kutu extends Modal {
        constructor(sinif, baslik, ikon) {
            super(`win-ayar ${sinif}`);
            const ust = new St.BoxLayout({style_class: 'win-ayar-ust', x_expand: true});
            ust.add_child(simge(ikon, 18));
            ust.add_child(new St.Label({text: baslik, style_class: 'win-ayar-baslik', x_expand: true, y_align: ORTA}));
            const x = new St.Button({style_class: 'win-geri', can_focus: true, accessible_name: cev('Kapat'), child: simge('window-close-symbolic')});
            x.connect('clicked', () => this.close());
            ust.add_child(x);
            this.ust = ust;
            this.box.add_child(ust);
        }

        // yer: 'baslat' (Başlat'ın yanı) ya da 'alt' (alt ortası)
        _goster(w, h, yer) {
            if (!super.open())
                return false;
            const m = this._monitor(), a = bosAlan(m), en = Math.min(w, a.w - 24);
            const boy = Math.min(h || this.box.get_preferred_height(en)[1], a.h - 24);
            this.box.set_size(en, h ? boy : -1);
            this.box.set_position(Math.round(a.x + (yer === 'baslat' ? 12 : (a.w - en) / 2)),
                Math.round(a.y + a.h - boy - 12));
            this.box.remove_all_transitions();
            this.box.set({opacity: 0, translation_y: 30});
            this.box.ease({opacity: 255, translation_y: 0, duration: 180, mode: AM.EASE_OUT_QUINT});
            return true;
        }

        _giris(ipucu) {
            const e = new St.Entry({style_class: 'win-start-search', can_focus: true, x_expand: true, hint_text: ipucu});
            this.root.connect('notify::visible', () => this.root.visible || e.set_text(''));
            return e;
        }

        _kaydir(cocuk) {
            const s = new St.ScrollView({x_expand: true, y_expand: true, overlay_scrollbars: true,
                hscrollbar_policy: St.PolicyType.NEVER, vscrollbar_policy: St.PolicyType.AUTOMATIC});
            s.set_child(cocuk);
            return s;
        }
    }

    class Calistir extends Kutu {
        constructor() {
            super('win-calistir', cev('Çalıştır'), 'system-run-symbolic');
            const l = new St.Label({style_class: 'win-kutu-yazi', text: cev('Açmak istediğin programın, klasörün, belgenin ya da internet sayfasının adını yaz.')});
            l.clutter_text.set({line_wrap: true, ellipsize: Pango.EllipsizeMode.NONE});
            this.box.add_child(l);
            this._e = this._giris('');
            this.box.add_child(this._e);
            this._hata = new St.Label({style_class: 'win-kutu-hata', visible: false});
            this._hata.clutter_text.set({line_wrap: true, ellipsize: Pango.EllipsizeMode.NONE});
            this.box.add_child(this._hata);
            const d = new St.BoxLayout({style_class: 'win-kutu-dugmeler', x_align: Clutter.ActorAlign.END, x_expand: true});
            for (const [ad, sinif, fn] of [[cev('Tamam'), 'win-kutu-dugme mavi', () => this._calistir()], [cev('İptal'), 'win-kutu-dugme', () => this.close()]]) {
                const b = new St.Button({label: ad, style_class: sinif, can_focus: true});
                b.connect('clicked', fn);
                d.add_child(b);
            }
            this.box.add_child(d);
            this._e.clutter_text.connect('activate', () => this._calistir());
            this._e.clutter_text.connect('text-changed', () => this._hata.hide());
            // GNOME'un komut geçmişi: yukarı / aşağı okla gelir
            this._gecmis = new History.HistoryManager({gsettingsKey: 'command-history', entry: this._e.clutter_text});
        }

        open() {
            this._hata.hide();
            if (this._goster(420, 0, 'baslat'))
                this._e.grab_key_focus();
        }

        _calistir() {
            const s = this._e.text.trim();
            if (!s)
                return;
            const kisa = ADLAR[s.toLowerCase().replace(/\.exe$/, '')];
            const yol = s.replace(/^~(?=\/|$)/, GLib.get_home_dir()).replace(/^%userprofile%/i, GLib.get_home_dir());
            const ctx = global.create_app_launch_context(0, -1);
            try {
                if (kisa)
                    kisa();
                else if (/^[a-z][a-z0-9+.-]+:\/\/\S+$/i.test(s) || /^mailto:/i.test(s))
                    Gio.AppInfo.launch_default_for_uri(s, ctx);
                else if (/^www\.\S+$/i.test(s))
                    Gio.AppInfo.launch_default_for_uri(`https://${s}`, ctx);
                else if (yol.startsWith('/') && GLib.file_test(yol, GLib.FileTest.EXISTS) &&
                    (GLib.file_test(yol, GLib.FileTest.IS_DIR) || !GLib.file_test(yol, GLib.FileTest.IS_EXECUTABLE)))
                    Gio.AppInfo.launch_default_for_uri(GLib.filename_to_uri(yol, null), ctx);
                else if (yol.startsWith('/') && GLib.file_test(yol, GLib.FileTest.IS_EXECUTABLE))
                    Util.trySpawn([yol]);       // adında boşluk olabilir
                else
                    Util.trySpawnCommandLine(yol);
                this._gecmis.addItem(s);
                this.close();
            } catch {
                this._hata.text = cev('“{0}” bulunamadı. Adı doğru yazdığından emin olup yeniden dene.', s);
                this._hata.show();
            }
        }
    }

    // ---------------------------------------------------------------- emoji
    const SEKME = [['🕘', null, 'Son kullanılanlar'], ['😀', 0, 'Yüzler'], ['👋', 1, 'İnsanlar'], ['🐵', 3, 'Doğa'], ['🍇', 4, 'Yiyecek'],
        ['🚗', 5, 'Yolculuk'], ['🎉', 6, 'Etkinlik'], ['💡', 7, 'Nesneler'], ['❤️', 8, 'Simgeler'], ['🏁', 9, 'Bayraklar']];
    const SUTUN = 9;

    class Emoji extends Kutu {
        constructor() {
            super('win-emoji', cev('Emoji'), 'face-smile-symbolic');
            this._e = this._giris(cev('Emoji ara'));
            this._e.clutter_text.connect('text-changed', () => this._ara());
            this._e.clutter_text.connect('activate', () => this._izgara.get_first_child()?.get_first_child()?.emit('clicked', 1));
            this.box.add_child(this._e);
            const s = new St.BoxLayout({style_class: 'win-emoji-sekmeler', x_expand: true});
            this._sekmeler = SEKME.map(([e, g, ad]) => {
                const b = new St.Button({label: e, style_class: 'win-emoji-sekme', can_focus: true, x_expand: true, accessible_name: cev(ad)});
                b.connect('clicked', () => {
                    this._e.set_text('');
                    this._sec(g);
                });
                s.add_child(b);
                return [b, g];
            });
            this.box.add_child(s);
            this._izgara = new St.BoxLayout({orientation: V, x_expand: true});
            this._sv = this._kaydir(this._izgara);
            this.box.add_child(this._sv);
            this._ad = new St.Label({style_class: 'win-row-sub win-emoji-ad'});
            this.box.add_child(this._ad);
        }

        _yukle() {
            if (this._liste)
                return;
            const i = 2 + ['tr', 'en', 'de', 'nl', 'fr', 'es', 'pt'].indexOf(dil.kod);
            this._liste = new TextDecoder().decode(GLib.file_get_contents(GLib.build_filenamev([HERE, 'emoji.txt']))[1]).split('\n')
                .filter(s => s && !s.startsWith('# ')).map(s => s.split('|')).map(p => ({e: p[0], g: +p[1], ad: p[i], ara: `${p[i]} ${p[3]}`.toLocaleLowerCase(dil.kod)}));
        }

        open() {
            this._yukle();
            if (!this._goster(420, 460, 'alt'))
                return;
            this._sec(conf.emoji?.length ? null : 0);
            this._e.grab_key_focus();
        }

        _sec(g) {
            for (const [b, k] of this._sekmeler)
                b[k === g ? 'add_style_pseudo_class' : 'remove_style_pseudo_class']('checked');
            this._doldur(g === null ? (conf.emoji ?? []).map(e => this._liste.find(x => x.e === e)).filter(x => x) : this._liste.filter(x => x.g === g));
        }

        _ara() {
            if (!this.isOpen)
                return;
            const s = this._e.text.trim().toLocaleLowerCase(dil.kod);
            if (!s) {
                this._sec(0);
                return;
            }
            this._sekmeler.forEach(([b]) => b.remove_style_pseudo_class('checked'));
            const p = s.split(/\s+/);
            this._doldur(this._liste.filter(x => p.every(k => x.ara.includes(k))).slice(0, 180));
        }

        // satırlar parça parça eklenir: yüzlerce emojiyi bir karede çizmek ekranı dondurur
        _doldur(l) {
            if (this._id)
                GLib.source_remove(this._id);
            this._id = 0;
            this._izgara.destroy_all_children();
            this._sv.vadjustment.value = 0;
            this._ad.text = l.length ? '' : cev('Sonuç yok');
            let i = 0;
            const ekle = n => {
                for (; n-- > 0 && i < l.length; i += SUTUN) {
                    const r = new St.BoxLayout({x_expand: true});
                    r.layout_manager.homogeneous = true;
                    for (const x of l.slice(i, i + SUTUN)) {
                        const b = new St.Button({label: x.e, style_class: 'win-emoji-oge', can_focus: true, x_expand: true, accessible_name: x.ad});
                        b.get_child().ellipsize = Pango.EllipsizeMode.NONE;
                        const goster = () => (b.hover || b.has_key_focus()) && (this._ad.text = x.ad.split(',')[0]);
                        b.connect('notify::hover', goster);
                        b.connect('key-focus-in', goster);
                        b.connect('clicked', () => this._yaz(x.e));
                        r.add_child(b);
                    }
                    this._izgara.add_child(r);
                }
                return i < l.length;
            };
            if (ekle(8)) {
                this._id = GLib.timeout_add(GLib.PRIORITY_DEFAULT_IDLE, 16, () => {
                    if (this.isOpen && ekle(3))
                        return GLib.SOURCE_CONTINUE;
                    this._id = 0;
                    return GLib.SOURCE_REMOVE;
                });
            }
        }

        _yaz(e) {
            confYaz({emoji: [e, ...(conf.emoji ?? []).filter(x => x !== e)].slice(0, 45)});
            this.close();
            yazdir(e);
        }

        destroy() {
            if (this._id)
                GLib.source_remove(this._id);
            this._id = 0;
            super.destroy();
        }
    }

    // ---------------------------------------------------------------- pano geçmişi (Windows'taki gibi önce açılması istenir)
    class Gecmis extends Kutu {
        constructor() {
            super('win-gecmis', cev('Pano geçmişi'), 'edit-paste-symbolic');
            this._yazilar = [];
            this._temizle = new St.Button({label: cev('Tümünü temizle'), style_class: 'win-kutu-dugme', can_focus: true, y_align: ORTA});
            this._temizle.connect('clicked', () => {
                this._yazilar = [];
                this._doldur();
            });
            this.ust.insert_child_at_index(this._temizle, 2);
            this._liste = new St.BoxLayout({orientation: V, style_class: 'win-ayar-liste', x_expand: true});
            this.box.add_child(this._kaydir(this._liste));
            this._kapat = new St.Button({label: cev('Pano geçmişini kapat'), style_class: 'win-kutu-dugme', can_focus: true, x_align: Clutter.ActorAlign.START});
            this._kapat.connect('clicked', () => this._durum(false));
            this.box.add_child(this._kapat);
            this._sel = global.display.get_selection();
            this._selId = this._sel.connect('owner-changed', (s, tur, kaynak) => {
                if (tur === Meta.SelectionType.SELECTION_CLIPBOARD && conf.panoGecmisi && !pano.sessiz)
                    this._oku(kaynak);
            });
        }

        _oku(kaynak) {
            const t = kaynak?.get_mimetypes() ?? [];
            // parola yöneticileri gizli olanı böyle işaretler
            if (t.includes('x-kde-passwordManagerHint') || !t.some(x => /^text\/plain|UTF8_STRING/.test(x)))
                return;
            St.Clipboard.get_default().get_text(St.ClipboardType.CLIPBOARD, (c, y) => {
                if (y?.trim() && y.length < 100000 && !this._bitti)
                    this._yazilar = [y, ...this._yazilar.filter(x => x !== y)].slice(0, 25);
            });
        }

        _durum(on) {
            confYaz({panoGecmisi: on});
            this._yazilar = [];
            this._doldur();
        }

        open() {
            this._doldur();
            if (this._goster(380, 440, 'alt'))
                (this._liste.get_children().find(c => c.can_focus) ?? this.root).grab_key_focus();
        }

        _not(yazi) {
            const l = new St.Label({text: yazi, style_class: 'win-kutu-yazi'});
            l.clutter_text.set({line_wrap: true, ellipsize: Pango.EllipsizeMode.NONE});
            this._liste.add_child(l);
        }

        _doldur() {
            this._liste.destroy_all_children();
            const on = !!conf.panoGecmisi;
            this._kapat.visible = on;
            this._temizle.visible = on && this._yazilar.length > 0;
            if (!on) {
                this._not(cev('Kopyaladığın yazılar burada birikir, istediğini yeniden yapıştırırsın. Yalnızca bellekte durur, oturumu kapatınca silinir.'));
                const b = new St.Button({label: cev('Etkinleştir'), style_class: 'win-kutu-dugme mavi', can_focus: true, x_align: Clutter.ActorAlign.START});
                b.connect('clicked', () => this._durum(true));
                this._liste.add_child(b);
                return;
            }
            if (!this._yazilar.length)
                this._not(cev('Henüz bir şey yok. Bir yazı kopyalayınca burada görünür.'));
            for (const y of this._yazilar) {
                const s = new St.BoxLayout({x_expand: true, style_class: 'win-row-box'});
                const l = new St.Label({text: y.trim().split('\n').slice(0, 3).join('\n').slice(0, 300), x_expand: true, y_align: ORTA});
                l.clutter_text.set({line_wrap: true, line_wrap_mode: Pango.WrapMode.WORD_CHAR, ellipsize: Pango.EllipsizeMode.NONE});
                const x = new St.Button({style_class: 'win-geri', can_focus: true, y_align: ORTA, accessible_name: cev('Sil'), child: simge('window-close-symbolic', 14)});
                s.add_child(l);
                s.add_child(x);
                const b = new St.Button({style_class: 'win-ayar-satir win-gecmis-oge', can_focus: true, x_expand: true, child: s, x_align: Clutter.ActorAlign.FILL});
                b.connect('clicked', () => {
                    this.close();
                    panodanYapistir(y);
                });
                x.connect('clicked', () => {
                    this._yazilar = this._yazilar.filter(z => z !== y);
                    this._doldur();
                });
                this._liste.add_child(b);
            }
        }

        destroy() {
            this._bitti = true;
            this._sel.disconnect(this._selId);
            super.destroy();
        }
    }

    // ---------------------------------------------------------------- Ctrl+Alt+Delete
    class Guvenlik extends Modal {
        constructor() {
            super('win-guvenlik-kutu');
            this.root.add_style_class_name('win-guvenlik');
        }

        open() {
            this.box.destroy_all_children();
            const sa = SystemActions.getDefault();
            sa.forceUpdate();
            const ogeler = [
                sa.can_lock_screen && [cev('Kilitle'), () => sa.activateLockScreen()],
                sa.can_switch_user && [cev('Kullanıcı değiştir'), () => sa.activateSwitchUser()],
                sa.can_logout && [cev('Oturumu kapat'), () => sa.activateLogout()],
                [cev('Parola değiştir'), () => Shell.AppSystem.get_default().lookup_app('gnome-users-panel.desktop')?.activate()],
                [cev('Görev Yöneticisi'), () => gorevYoneticisi()],
                null,
                sa.can_power_off && [cev('Kapat'), () => sa.activatePowerOff()],
                [cev('İptal'), () => {}],
            ].filter(o => o !== false);
            let ilk = null;
            for (const o of ogeler) {
                if (!o) {
                    this.box.add_child(new St.Widget({height: 28}));
                    continue;
                }
                const b = new St.Button({label: o[0], style_class: 'win-guvenlik-oge', can_focus: true, x_expand: true});
                b.connect('clicked', () => {
                    this.close();
                    o[1]();
                });
                this.box.add_child(b);
                ilk ??= b;
            }
            if (!super.open())
                return;
            const m = this._monitor(), [, h] = this.box.get_preferred_height(320);
            this.box.set_size(320, -1);
            this.box.set_position(Math.round((m.width - 320) / 2), Math.round((m.height - h) / 2));
            this.box.remove_all_transitions();
            this.box.set({opacity: 255, translation_y: 0});
            this.root.remove_all_transitions();
            this.root.opacity = 0;
            this.root.ease({opacity: 255, duration: 160, mode: AM.EASE_OUT_QUAD});
            ilk.grab_key_focus();
        }

        close() {
            super.close();
            this.root.ease({opacity: 0, duration: 130, mode: AM.EASE_OUT_QUAD});
        }

        _key(ev) {
            const k = ev.get_key_symbol();
            if (k === Clutter.KEY_Up || k === Clutter.KEY_Down) {
                this.box.navigate_focus(global.stage.key_focus, k === Clutter.KEY_Up ? St.DirectionType.UP : St.DirectionType.DOWN, true);
                return Clutter.EVENT_STOP;
            }
            return super._key(ev);
        }
    }

    const k = {calistir: new Calistir(), emoji: new Emoji(), gecmis: new Gecmis(), guvenlik: new Guvenlik()};
    return {...k, hepsi: Object.values(k)};
};
