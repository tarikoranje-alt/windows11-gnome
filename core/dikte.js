// Sesle yazma (Super+H) ve canlı altyazı (Super+Ctrl+L). Tanımayı ses.py bilgisayarın içinde yapar;
// dilin paketi (yaklaşık 40 MB) ilk kullanımda sorularak bir kez iner.
import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Pango from 'gi://Pango';
import St from 'gi://St';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {conf, confYaz} from './win-ortak.js';
import {bosAlan} from './cubuk.js';
import {cev, dil, DILLER} from './dil.js';
import {yazdir} from './kisayol.js';

const V = Clutter.Orientation.VERTICAL, ORTA = Clutter.ActorAlign.CENTER, AM = Clutter.AnimationMode;
const BETIK = GLib.build_filenamev([GLib.path_get_dirname(GLib.filename_from_uri(import.meta.url)[0]), 'ses.py']);
const PAKET = GLib.build_filenamev([GLib.get_user_data_dir(), 'win11', 'ses']);
const SESSIZLIK = 40;       // saniye: sesle yazmada bu kadar konuşulmazsa mikrofon kapanır

// söylenen noktalama → yazılan
const NOKTALAMA = {
    tr: {'nokta': '.', 'virgül': ',', 'soru işareti': '?', 'ünlem': '!', 'iki nokta': ':', 'yeni satır': '\n'},
    en: {'period': '.', 'full stop': '.', 'comma': ',', 'question mark': '?', 'exclamation mark': '!', 'exclamation point': '!', 'colon': ':', 'new line': '\n'},
    de: {'punkt': '.', 'komma': ',', 'fragezeichen': '?', 'ausrufezeichen': '!', 'doppelpunkt': ':', 'neue zeile': '\n'},
    nl: {'punt': '.', 'komma': ',', 'vraagteken': '?', 'uitroepteken': '!', 'dubbele punt': ':', 'nieuwe regel': '\n'},
    fr: {'point': '.', 'virgule': ',', "point d'interrogation": '?', "point d'exclamation": '!', 'deux points': ':', 'à la ligne': '\n'},
    es: {'punto': '.', 'coma': ',', 'signo de interrogación': '?', 'signo de exclamación': '!', 'dos puntos': ':', 'nueva línea': '\n'},
    pt: {'ponto': '.', 'vírgula': ',', 'ponto de interrogação': '?', 'ponto de exclamação': '!', 'dois pontos': ':', 'nova linha': '\n'},
};

// noktalama sözcüklerini çevirir, cümle başını büyütür. bas: yeni cümle mi başlıyor → [yazı, sonraki bas]
export function duzYazi(y, kod, bas) {
    const n = NOKTALAMA[kod] ?? {};
    for (const s of Object.keys(n).sort((a, b) => b.length - a.length))
        y = y.replace(new RegExp(`(^|\\s)${s}(?=\\s|$)`, 'gu'), n[s]);
    y = y.replace(/\n\s+/g, '\n');
    let c = '';
    for (const h of y) {
        const harf = /\p{L}/u.test(h);
        c += bas && harf ? h.toLocaleUpperCase(kod) : h;
        if (harf || /\d/.test(h))
            bas = false;
        else if (/[.?!\n]/.test(h))
            bas = true;
    }
    return [c, bas];
}

class SesKutusu {
    // is_: 'dinle' (sesle yazma) ya da 'altyazi'
    constructor(is_) {
        this._is = is_;
        this._alt = is_ === 'altyazi';
        this._anahtar = this._alt ? 'altyaziDil' : 'dikteDil';
        this._oturum = Main.sessionMode.connect('updated', () => Main.sessionMode.isLocked && this.kapat());
    }

    get acik() {
        return !!this.kutu;
    }

    get _dil() {
        return NOKTALAMA[conf[this._anahtar]] ? conf[this._anahtar] : dil.kod;
    }

    toggle() {
        this.acik ? this.kapat() : this.ac();
    }

    ac() {
        if (this.acik)
            return;
        const k = this.kutu = new St.BoxLayout({style_class: `win-ses ${this._alt ? 'altyazi' : 'dikte'}`, reactive: true});
        this._simge = new St.Button({style_class: 'win-ses-simge', can_focus: false, y_align: ORTA, accessible_name: cev(this._alt ? 'Canlı altyazı' : 'Sesle yazma'),
            child: new St.Icon({icon_name: this._alt ? 'media-view-subtitles-symbolic' : 'audio-input-microphone-symbolic', icon_size: 20})});
        this._simge.connect('clicked', () => (this._p ? this._dur() : this._basla()));
        const v = new St.BoxLayout({orientation: V, x_expand: true, y_align: ORTA, style_class: 'win-ses-orta'});
        this._yazi = new St.Label({style_class: 'win-ses-yazi', x_expand: true});
        this._yazi.clutter_text.set({line_wrap: true, line_wrap_mode: Pango.WrapMode.WORD_CHAR, ellipsize: Pango.EllipsizeMode.NONE});
        this._indir = new St.Button({style_class: 'win-kutu-dugme mavi', label: cev('İndir'), y_align: ORTA, visible: false});
        this._indir.connect('clicked', () => this._indirBasla());
        v.add_child(this._yazi);
        this._dilD = new St.Button({style_class: 'win-start-more', label: this._dil.toUpperCase(), y_align: ORTA, accessible_name: cev('Dil')});
        this._dilD.connect('clicked', () => this._dilDegis());
        const x = new St.Button({style_class: 'win-geri', y_align: ORTA, accessible_name: cev('Kapat'), child: new St.Icon({icon_name: 'window-close-symbolic', icon_size: 16})});
        x.connect('clicked', () => this.kapat());
        for (const c of [this._simge, v, this._indir, this._dilD, x])
            k.add_child(c);
        // odağı almaz: yazı, açık olan pencereye gider
        Main.layoutManager.addTopChrome(k);
        this._yazi.clutter_text.connect('text-changed', () => this._yer());
        this._yer();
        k.opacity = 0;
        k.ease({opacity: 255, duration: 160, mode: AM.EASE_OUT_QUAD});
        this._denetle();
    }

    _yer() {
        const m = Main.layoutManager.primaryMonitor, b = bosAlan(m), k = this.kutu;
        if (!k || !m)
            return;
        const w = Math.min(this._alt ? 860 : 520, b.w - 40);
        k.width = w;
        // kutu, satır kaydırılmış yazının yüksekliğini kendi hesaplayamıyor
        const yw = w - 184 - (this._indir.visible ? this._indir.get_preferred_width(-1)[1] + 12 : 0);
        this._yazi.width = yw;
        k.height = Math.max(62, Math.ceil(this._yazi.get_preferred_height(yw)[1]) + 24);
        k.set_position(Math.round(m.x + b.x + (b.w - w) / 2), Math.round(m.y + b.y + (this._alt ? b.h - k.height - 24 : 24)));
    }

    _goster(yazi, indir = false) {
        this._yazi.text = yazi;
        this._indir.visible = indir;
        this._dilD.label = this._dil.toUpperCase();
        this._yer();
    }

    // sırayla yedi dil
    _dilDegis() {
        const l = DILLER.map(d => d[0]);
        this._dur();
        confYaz({[this._anahtar]: l[(l.indexOf(this._dil) + 1) % l.length]});
        this._denetle();
    }

    _denetle() {
        const ad = DILLER.find(d => d[0] === this._dil)[1];
        this._goster('…');
        let var_ = null;
        this._calistir('var', o => (var_ = o), () => {
            if (var_?.var)
                this._basla();
            else if (var_?.islemci === false)
                this._goster(cev('Bu bilgisayarın işlemcisi desteklenmiyor.'));
            else
                this._goster(cev('{0} ses paketi bir kez indirilir (yaklaşık 40 MB). Tanıma bilgisayarında yapılır, sesin dışarı çıkmaz.', ad), true);
        });
    }

    _indirBasla() {
        let hata = null;
        this._goster(cev('İndiriliyor… {0}', '0%'));
        this._calistir('indir', o => {
            hata = o.hata ?? hata;
            if (o.indir !== undefined)
                this._yazi.text = cev('İndiriliyor… {0}', `${Math.round(o.indir * 100)}%`);
        }, () => (hata ? this._goster(cev('İndirilemedi. İnternet bağlantını denetleyip yeniden dene.'), true) : this._denetle()));
    }

    _basla() {
        this._bas = true;
        this._satir = [];
        this._simge.add_style_pseudo_class('checked');
        this._goster(cev('Hazırlanıyor…'));
        this._ses();
        this._calistir(this._is, o => this._geldi(o), () => {
            this._simge?.remove_style_pseudo_class('checked');
            this._sesDur();
        });
    }

    _geldi(o) {
        if (o.hata)
            this._goster(o.hata === 'kaydedici' ? cev('Ses kaydedici bulunamadı (pw-record ya da parec).') : cev('Ses alınamadı.'));
        else if (o.hazir)
            this._goster(this._alt ? cev('Bilgisayardan çıkan konuşma burada yazıya dökülür.') : cev('Dinliyorum…'));
        if (o.ara === undefined && o.yazi === undefined)
            return;
        this._sonSes = GLib.get_monotonic_time();
        if (this._alt) {
            if (o.yazi)
                this._satir = [...this._satir, o.yazi].slice(-2);
            const s = [...this._satir, ...o.ara ? [o.ara] : []].slice(-2);
            this._yazi.text = s.map(y => duzYazi(y, this._dil, true)[0]).join('\n');
        } else if (o.yazi) {
            const [y, bas] = duzYazi(o.yazi, this._dil, this._bas);
            this._bas = bas;
            this._yazi.text = y;
            yazdir(/^[.,?!:\n]/.test(y) || this._ilk ? y : ` ${y}`);
            this._ilk = false;
        } else if (o.ara) {
            this._yazi.text = o.ara;
        }
    }

    _ses() {
        this._ilk = true;
        this._sonSes = GLib.get_monotonic_time();
        if (this._alt)
            return;
        this._sesId ||= GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 5, () => {
            if (GLib.get_monotonic_time() - this._sonSes < SESSIZLIK * 1e6)
                return GLib.SOURCE_CONTINUE;
            this._sesId = 0;
            this._dur();
            return GLib.SOURCE_REMOVE;
        });
    }

    _sesDur() {
        if (this._sesId)
            GLib.source_remove(this._sesId);
        this._sesId = 0;
    }

    _calistir(is_, satir, bitince) {
        this._oldur();
        let p;
        try {
            p = this._p = Gio.Subprocess.new([GLib.find_program_in_path('python3') ?? '/usr/bin/python3', '-I', BETIK, PAKET, is_, this._dil],
                Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_SILENCE);
        } catch (e) {
            logError(e, 'Windows11: ses');
            return;
        }
        const g = new Gio.DataInputStream({base_stream: p.get_stdout_pipe()});
        const oku = () => g.read_line_async(GLib.PRIORITY_DEFAULT, null, (o, r) => {
            let s = null;
            try {
                [s] = o.read_line_finish_utf8(r);
            } catch {}
            if (this._p !== p || !this.acik)
                return;
            if (s === null) {
                this._p = null;
                bitince();
                return;
            }
            satir(JSON.parse(s));
            oku();
        });
        oku();
    }

    // SIGTERM: ses.py kaydediciyi de kapatır
    _oldur() {
        this._p?.send_signal(15);
        this._p = null;
    }

    _dur() {
        this._oldur();
        this._sesDur();
        this._simge?.remove_style_pseudo_class('checked');
        if (this.acik)
            this._goster(cev('Durdu. Sürdürmek için soldaki düğmeye bas.'));
    }

    kapat() {
        this._oldur();
        this._sesDur();
        this.kutu?.destroy();
        this.kutu = this._simge = null;
    }

    destroy() {
        Main.sessionMode.disconnect(this._oturum);
        this.kapat();
    }
}

export class Sesler {
    constructor() {
        this.dikte = new SesKutusu('dinle');
        this.altyazi = new SesKutusu('altyazi');
    }

    destroy() {
        this.dikte.destroy();
        this.altyazi.destroy();
    }
}
