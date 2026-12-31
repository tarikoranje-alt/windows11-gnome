// Çubuğun sağındaki simgeler: boyları, araları ve hangilerinin görüneceği.
// Sistem simgelerini (ağ, ses, pil…) GNOME kendisi açıp kapatır: kapattıklarımız yeniden açılırsa geri gizlenir.
// Mikrofon, kamera, konum ve ekran paylaşımı uyarıları gizlenemez.
import GObject from 'gi://GObject';
import Gio from 'gi://Gio';
import St from 'gi://St';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {conf} from './win-ortak.js';
import {dikey, kalinlik} from './cubuk.js';
import {cev} from './dil.js';

const sinir = (v, a, b) => Math.max(a, Math.min(b, v));
const VARSAYILAN = 16;
export const ARA = [2, 30];
// çubuk inceldikçe sığacak en büyük boy da küçülür
export const boylar = () => [12, Math.min(32, kalinlik() - 12)];
export function yazilar() {
    const k = kalinlik() - 8;
    const sigan = dikey() ? k / (conf.saniye ? 4.2 : 2.8) : k / (conf.tarih === false ? 1.4 : 2.6);
    return [9, sinir(Math.floor(sigan), 12, 20)];
}
export const tepsiBoy = () => sinir(Math.round(conf.tepsiBoy) || VARSAYILAN, ...boylar());
export const tepsiAra = () => (conf.tepsiAra >= 0 ? sinir(Math.round(conf.tepsiAra), ...ARA) : 12);
export const saatBoy = () => sinir(Math.round(conf.saatBoy) || (dikey() ? 11 : 12), ...yazilar());

// [anahtar, görünen ad, Hızlı Ayarlar'daki yeri, açıklama]
const YALNIZ = 'Yalnızca açıkken görünür.';
const SISTEM = [
    ['ag', 'Ağ', '_network'],
    ['ses', 'Ses', '_volumeOutput'],
    ['pil', 'Pil', '_system'],
    ['bluetooth', 'Bluetooth', '_bluetooth', YALNIZ],
    ['gece', 'Gece ışığı', '_nightLight', YALNIZ],
    ['guc', 'Güç modu', '_powerProfiles', YALNIZ],
    ['ucak', 'Uçak modu', '_rfkill', YALNIZ],
    ['rahatsiz', 'Rahatsız etmeyin', '_doNotDisturb', YALNIZ],
];
const UYARI = ['_remoteAccess', '_camera', '_volumeInput', '_location', '_unsafeMode'];
const GNOME_ICI = ['_brightness', '_thunderbolt', '_darkMode', '_backlight', '_autoRotate'];
const UYARI_DUGME = ['screenRecording', 'screenSharing'];
const BILINEN = {a11y: 'Erişilebilirlik', keyboard: 'Klavye dili', dwellClick: 'Bekleyerek tıklama'};

const hizli = () => Main.panel.statusArea.quickSettings;

// ayrı duran simge (eklenti ya da uygulama) → oturumlar arasında değişmeyen anahtar
function anahtar(kap) {
    const [ad, b] = Object.entries(Main.panel.statusArea).find(([, x]) => x?.container === kap) ?? [];
    // AppIndicator adları her açılışta değişir: uygulamanın kendi kimliği
    const uyg = b?._indicator?.id || b?._icon?.wm_class;
    return uyg ? `uyg:${uyg}` : ad ?? kap.child?.accessible_name ?? '';
}

function adi(kap, k) {
    if (BILINEN[k])
        return cev(BILINEN[k]);
    const b = kap.child;
    return b?._indicator?.title || Main.extensionManager.lookup(k)?.metadata.name || b?.accessible_name || k.replace(/^uyg:/, '');
}

export class Tepsi {
    // degisti(): GNOME ya da bir eklenti sonradan simge ekledi
    constructor(degisti) {
        this._gizli = new Map();
        const k = this._kutu = hizli()?._indicators;
        if (!k)
            return;
        // hepsi kapatılırsa Hızlı Ayarlar yine açılabilsin
        this._yedek = new St.Icon({icon_name: 'preferences-system-symbolic', style_class: 'system-status-icon', visible: false});
        k.add_child(this._yedek);
        this._ekId = k.connect('child-added', degisti);
        this._izle = new Map();
    }

    // ---- sistem simgeleri
    _gizle(c, on) {
        if (on && !this._gizli.has(c)) {
            this._gizli.set(c, [c.connect('notify::visible', () => c.visible && c.hide()),
                c.connect('destroy', () => this._gizli.delete(c))]);
            c.hide();
        } else if (!on && this._gizli.has(c)) {
            this._gizli.get(c).forEach(id => c.disconnect(id));
            this._gizli.delete(c);
            // görünüp görünmeyeceğine yine GNOME karar verir
            if (c._syncIndicatorsVisible)
                c._syncIndicatorsVisible();
            else
                c.show();
        }
    }

    // başka eklentilerin Hızlı Ayarlar'a koyduğu simgeler (tür adının sonundaki sürüm damgası sayılmaz)
    _ekler() {
        const qs = hizli(), bilinen = [...SISTEM.map(s => s[2]), ...UYARI, ...GNOME_ICI].map(a => qs[a]);
        return this._kutu.get_children().filter(c => c !== this._yedek && !bilinen.includes(c))
            .map(c => [`qs:${GObject.type_name(c.constructor.$gtype).replace(/\d{8,}$/, '')}`, c.quickSettingsItems?.[0]?.title, c])
            .filter(([, ad]) => ad);
    }

    _yedekle() {
        const bos = !this._kutu.get_children().some(c => c !== this._yedek && c.visible);
        if (this._yedek.visible !== bos)
            this._yedek.visible = bos;
    }

    // kilitliyken GNOME'un kendi hali
    uygula() {
        const kilitli = Main.sessionMode.isLocked, p = Main.panel, n = kilitli ? VARSAYILAN : tepsiBoy();
        for (const c of p.get_style_class_name()?.split(/\s+/) ?? []) {
            if (/^tepsi-\d+$/.test(c) && c !== `tepsi-${n}`)
                p.remove_style_class_name(c);
        }
        if (n !== VARSAYILAN)
            p.add_style_class_name(`tepsi-${n}`);
        if (!this._kutu)
            return;
        const qs = hizli();
        for (const [k, , yer] of SISTEM) {
            if (qs[yer])
                this._gizle(qs[yer], !kilitli && conf.tepsiGizli.includes(k));
        }
        for (const [k, , c] of this._ekler())
            this._gizle(c, !kilitli && conf.tepsiGizli.includes(k));
        const ozel = !kilitli && conf.tepsiAra >= 0, a = tepsiAra();
        this._kutu.style = ozel ? `spacing: ${a}px;` : null;
        for (const c of this._kutu.get_children()) {
            if (c instanceof St.BoxLayout)
                c.style = ozel ? `padding: 0; spacing: ${Math.round(a / 2)}px;` : null;
            if (c !== this._yedek && !this._izle.has(c)) {
                this._izle.set(c, [c.connect('notify::visible', () => this._yedekle()), c.connect('destroy', () => this._izle.delete(c))]);
            }
        }
        const yuzde = qs._system?._percentageLabel;
        if (yuzde)
            yuzde.style = !kilitli && conf.saatBoy ? `font-size: ${saatBoy()}px;` : null;
        this._yedekle();
    }

    // ---- ayrı duran simgeler: 'ok' (okla açılıp kapanır), 'hep', 'yok'
    yer(kap) {
        const k = anahtar(kap);
        if (UYARI_DUGME.includes(k))
            return 'hep';
        return conf.tepsiYok.includes(k) ? 'yok' : conf.tepsiHep.includes(k) ? 'hep' : 'ok';
    }

    // ---- ayar penceresi için
    sistem() {
        const qs = hizli();
        const pil = qs?._system?._systemItem?._powerToggle?._proxy?.IsPresent;
        return [
            ...SISTEM.filter(([k, , yer]) => qs?.[yer] && (k !== 'pil' || pil)).map(([k, ad, , alt]) => ({k, ad: cev(ad), alt: alt ? cev(alt) : ''})),
            ...this._kutu ? this._ekler().map(([k, ad]) => ({k, ad, alt: ''})) : [],
        ];
    }

    ayri(kaplar) {
        const gorulen = new Set();
        return kaplar.map(c => ({k: anahtar(c), c})).filter(({k}) => k && !UYARI_DUGME.includes(k) && !gorulen.has(k) && gorulen.add(k))
            .map(({k, c}) => ({k, ad: adi(c, k), yer: this.yer(c), alt: c.child?.visible ?? true ? '' : cev(YALNIZ)}));
    }

    // pil yüzdesi GNOME'un kendi ayarıdır
    get yuzde() {
        this._iface ??= new Gio.Settings({schema_id: 'org.gnome.desktop.interface'});
        return this._iface.get_boolean('show-battery-percentage');
    }

    set yuzde(v) {
        this._iface.set_boolean('show-battery-percentage', v);
    }

    destroy() {
        const p = Main.panel;
        for (const c of p.get_style_class_name()?.split(/\s+/) ?? []) {
            if (/^tepsi-\d+$/.test(c))
                p.remove_style_class_name(c);
        }
        if (!this._kutu)
            return;
        this._kutu.disconnect(this._ekId);
        this._izle.forEach((ids, c) => ids.forEach(id => c.disconnect(id)));
        this._izle.clear();
        [...this._gizli.keys()].forEach(c => this._gizle(c, false));
        this._yedek.destroy();
        this._kutu.style = null;
        for (const c of this._kutu.get_children()) {
            if (c instanceof St.BoxLayout)
                c.style = null;
        }
        const yuzde = hizli()?._system?._percentageLabel;
        if (yuzde)
            yuzde.style = null;
    }
}
