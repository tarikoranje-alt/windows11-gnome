// Windows 11 görünümünün çekirdeği. extension.js (yükleyici) bunu live/<damga>/ klasöründen
// içe aktarır; yeni sürüm kurulunca oturumu kapatmadan yerine geçer.
//
// Seçenek yok: eklenti açıkken Windows 11, kapalıyken bilgisayarın kendi görünümü. Açık/koyu,
// Hızlı Ayarlar'daki Koyu Stil düğmesini izler. Görev çubuğu, Başlat ve paneller pencereler.js'te.
//
// Değiştirilen ayarların asılları ~/.cache/win11/ altında durur, eklenti kapanınca geri yazılır.
import {ekCss} from './uyum.js';
import GLib from 'gi://GLib';
import Gio from 'gi://Gio';
import St from 'gi://St';
import {Animasyonlar} from './animasyon.js';
import {Cakisanlar} from './cakisan.js';
import {Pencereler, temizle} from './pencereler.js';
import {dil} from './dil.js';

const TAG = 'Windows11';
const DAMGA = import.meta.url.split('/').slice(-2)[0].replace(/\W/g, '');
const CACHE = GLib.build_filenamev([GLib.get_user_cache_dir(), 'win11']);
const DURUM = GLib.build_filenamev([CACHE, 'durum.json']);     // yalnızca uygulanmışken var
const VURGU = 'blue';
// aynı düzeni kuran çok görünümlü sürüm: ikisi aynı anda çalışamaz, o açıkken bu bekler
const TEMA = 'premium@tarik';

function durumOku() {
    try {
        return JSON.parse(new TextDecoder().decode(GLib.file_get_contents(DURUM)[1]));
    } catch {
        return null;
    }
}

class Windows11 {
    constructor(kok, dir) {
        this._kok = kok;            // eklenti klasörü (duvar kağıtları burada, yeri sabit)
        this._dir = dir;            // live/<damga>
        this._bg = new Gio.Settings({schema_id: 'org.gnome.desktop.background'});
        this._iface = new Gio.Settings({schema_id: 'org.gnome.desktop.interface'});
        this._acik = false;
        // görev çubuğundaki menüden dil seçilince pencereler yeni dille baştan kurulur
        dil.degisti = () => {
            if (this._dilId)
                GLib.source_remove(this._dilId);
            this._dilId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 300, () => {
                this._dilId = 0;
                if (this._win) {
                    this._win.destroy(true);
                    this._pencereler();
                }
                return GLib.SOURCE_REMOVE;
            });
        };
        this._temaIds = ['enabled-extensions', 'disabled-extensions'].map(a =>
            global.settings.connect(`changed::${a}`, () => this._esitle()));
        try {
            this._esitle();
        } catch (e) {
            // yarım kalmasın: o ana dek yapılanı geri al, bilgisayarın kendi görünümüyle devam et
            logError(e, TAG);
            this._kaldir();
        }
        // düzen kurulmadıysa (çökme, bekleme) önceki oturumdan kalan ayarları geri al
        if (!this._acik) {
            this._geriYaz(durumOku());
            temizle();
        }
    }

    _temaAcik() {
        return global.settings.get_strv('enabled-extensions').includes(TEMA) &&
            !global.settings.get_strv('disabled-extensions').includes(TEMA);
    }

    _esitle() {
        const iste = !this._temaAcik();
        if (iste && !this._acik)
            this._uygula();
        else if (!iste && this._acik)
            this._kaldir();
    }

    get _koyu() {
        return this._iface.get_string('color-scheme') === 'prefer-dark';
    }

    _arka(ad) {
        return GLib.filename_to_uri(GLib.build_filenamev([this._kok, 'arka', ad]), null);
    }

    _bizim(uri) {
        return uri.startsWith(`${GLib.filename_to_uri(this._kok, null)}/`);
    }

    // GNOME 47'den önce vurgu rengi ayarı yok
    _vurgu(yeni = null) {
        if (!this._iface.settings_schema.has_key('accent-color'))
            return null;
        if (yeni)
            this._iface.set_string('accent-color', yeni);
        return this._iface.get_string('accent-color');
    }

    _uygula() {
        this._acik = true;
        this._asil = durumOku() ?? {
            uri: this._bg.get_string('picture-uri'),
            dark: this._bg.get_string('picture-uri-dark'),
            options: this._bg.get_string('picture-options'),
            accent: this._vurgu(),
        };
        this._yaz();
        this._vurgu(VURGU);
        this._renk();
        this._bgIds = ['picture-uri', 'picture-uri-dark'].map(a =>
            this._bg.connect(`changed::${a}`, () => this._duvarSonra()));
        this._semaId = this._iface.connect('changed::color-scheme', () => {
            this._renk();
            this._win?.setDark(this._koyu);
        });
        this._anim = new Animasyonlar();
        this._cakisan = new Cakisanlar();
        this._pencereler();
    }

    _pencereler() {
        this._win = null;
        try {
            this._win = new Pencereler(this._dir);
        } catch (e) {
            // çubuksuz, Başlat'sız yarım bir masaüstü kalmasın: duvar kağıdı, renkler ve animasyonlar da geri alınır
            logError(e, TAG);
            this._kaldir();
            temizle();
        }
    }

    _yaz() {
        GLib.mkdir_with_parents(CACHE, 0o755);
        GLib.file_set_contents(DURUM, JSON.stringify(this._asil));
    }

    // açık ya da koyu: kabuğun biçimi + duvar kağıdı
    _renk() {
        const ad = this._koyu ? 'win-koyu' : 'win';
        const kendi = this._asil.kendi;         // kullanıcı kendi duvar kağıdını seçtiyse ona dokunma
        const duvar = this._arka(`${ad}-masaustu-3b.jpg`);
        if (!kendi) {
            this._bg.set_string('picture-uri', duvar);
            this._bg.set_string('picture-uri-dark', duvar);
            this._bg.set_string('picture-options', 'zoom');
        }
        const zemin = kendi ? this._bg.get_string(this._koyu ? 'picture-uri-dark' : 'picture-uri') : this._arka(`${ad}-genel-3b.jpg`);
        const [, b] = GLib.file_get_contents(GLib.build_filenamev([this._dir, this._koyu ? 'tema-win-koyu.css' : 'tema-win.css']));
        const yol = GLib.build_filenamev([CACHE, `tema-${DAMGA}${this._koyu ? '-koyu' : ''}.css`]);
        GLib.file_set_contents(yol, new TextDecoder().decode(b).replaceAll('@ARKA@', zemin) + ekCss(this._dir, this._koyu));
        const tema = St.ThemeContext.get_for_stage(global.stage).get_theme();
        const dosya = Gio.File.new_for_path(yol);
        const eski = this._css;
        if (eski?.equal(dosya))
            tema.unload_stylesheet(eski);
        tema.load_stylesheet(dosya);
        if (eski && !eski.equal(dosya))
            tema.unload_stylesheet(eski);
        this._css = dosya;
        this._biciTemizle(DAMGA);
    }

    // eski sürümlerden kalan biçim dosyaları; kalsin: bu sürümünki durur
    _biciTemizle(kalsin = null) {
        try {
            const en = Gio.File.new_for_path(CACHE).enumerate_children('standard::name', 0, null);
            let i;
            while ((i = en.next_file(null))) {
                const ad = i.get_name();
                if (/^tema-\w+(-koyu)?\.css$/.test(ad) && !(kalsin && ad.startsWith(`tema-${kalsin}`)))
                    en.get_child(i).delete(null);
            }
            en.close(null);
        } catch {}
    }

    // Ayarlar'dan başka duvar kağıdı seçilirse o kalsın
    _duvarSonra() {
        if (this._duvarId)
            return;
        this._duvarId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 300, () => {
            this._duvarId = 0;
            const kendi = ['picture-uri', 'picture-uri-dark'].some(a => !this._bizim(this._bg.get_string(a)));
            if (kendi) {
                this._asil.kendi = true;
                this._yaz();
                this._renk();
            }
            return GLib.SOURCE_REMOVE;
        });
    }

    // canli: yeni sürüme geçiliyor, duvar kağıdı ve vurgu rengi olduğu gibi kalır
    _kaldir(canli = false) {
        this._acik = false;
        this._bgIds?.forEach(id => this._bg.disconnect(id));
        if (this._semaId)
            this._iface.disconnect(this._semaId);
        this._bgIds = this._semaId = null;
        if (this._duvarId)
            GLib.source_remove(this._duvarId);
        this._duvarId = 0;
        this._cakisan?.destroy();
        this._cakisan = null;
        this._anim?.destroy();
        this._anim = null;
        this._win?.destroy(canli);
        this._win = null;
        if (this._css)
            St.ThemeContext.get_for_stage(global.stage).get_theme().unload_stylesheet(this._css);
        this._css = null;
        if (!canli) {
            this._biciTemizle();
            this._geriYaz(this._asil);
        }
        this._asil = null;
    }

    _geriYaz(asil) {
        if (!asil)
            return;
        if (this._bizim(this._bg.get_string('picture-uri')) && !this._bizim(asil.uri))
            this._bg.set_string('picture-uri', asil.uri);
        if (this._bizim(this._bg.get_string('picture-uri-dark')) && !this._bizim(asil.dark))
            this._bg.set_string('picture-uri-dark', asil.dark);
        if (!asil.kendi)
            this._bg.set_string('picture-options', asil.options);
        if (asil.accent && this._vurgu() === VURGU)
            this._vurgu(asil.accent);
        try {
            Gio.File.new_for_path(DURUM).delete(null);
        } catch {}
    }

    destroy(canli) {
        this._temaIds.forEach(id => global.settings.disconnect(id));
        dil.degisti = null;
        if (this._dilId)
            GLib.source_remove(this._dilId);
        if (this._acik)
            this._kaldir(canli);
    }
}

// yükleyicinin kullandığı arayüz
export class Core {
    constructor(ext, dir) {
        this._ext = ext;
        this._dir = dir;
    }

    enable() {
        this._core = new Windows11(this._ext.path, this._dir);
        if (GLib.getenv('WIN11_DEV') === '1')
            globalThis.win11 = this._core;
    }

    disable(canli = false) {
        this._core?.destroy(canli);
        this._core = null;
        delete globalThis.win11;
    }
}
