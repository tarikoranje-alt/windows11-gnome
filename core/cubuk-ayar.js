// Görev çubuğu ayarları penceresi: Windows Ayarlar'daki gibi satırlar. Değişiklik anında görünür.
import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import St from 'gi://St';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';
import {Slider} from 'resource:///org/gnome/shell/ui/slider.js';
import {conf, confYaz, CUBUK, mod, PENCERE} from './win-ortak.js';
import {KALIN, SIMGE, dikey, kalinlik, saydamlik, simgeBoy} from './cubuk.js';
import {ARA, boylar, saatBoy, tepsiAra, tepsiBoy, yazilar} from './tepsi.js';
import {tarayici} from './dis.js';
import {cev} from './dil.js';

const V = Clutter.Orientation.VERTICAL, ORTA = Clutter.ActorAlign.CENTER;

export const ayarSinifi = Modal => class CubukAyar extends Modal {
    // win: Pencereler (sağdaki simgelerin listesi ondan gelir)
    constructor(degisti, win) {
        super('win-ayar');
        this._degisti = degisti;
        this._win = win;
        const ust = new St.BoxLayout({style_class: 'win-ayar-ust', x_expand: true});
        ust.add_child(new St.Icon({icon_name: 'preferences-system-symbolic', icon_size: 18, y_align: ORTA}));
        ust.add_child(new St.Label({text: cev('Görev çubuğu ayarları'), style_class: 'win-ayar-baslik', x_expand: true, y_align: ORTA}));
        const x = new St.Button({style_class: 'win-geri', can_focus: true, accessible_name: cev('Kapat'),
            child: new St.Icon({icon_name: 'window-close-symbolic', icon_size: 16})});
        x.connect('clicked', () => this.close());
        ust.add_child(x);
        this.box.add_child(ust);
        const sv = new St.ScrollView({x_expand: true, y_expand: true, overlay_scrollbars: true,
            hscrollbar_policy: St.PolicyType.NEVER, vscrollbar_policy: St.PolicyType.AUTOMATIC});
        this._liste = new St.BoxLayout({orientation: V, style_class: 'win-ayar-liste', x_expand: true});
        sv.set_child(this._liste);
        this._kaydir = sv;
        this.box.add_child(sv);
    }

    // yer: 'simge' verilirse o bölümden başlar
    open(yer = '') {
        if (this.isOpen)
            return false;
        this._doldur(!yer);
        if (!super.open())
            return false;
        const m = this._monitor(), w = Math.min(600, m.width - 120), h = Math.min(640, m.height - 140);
        this.box.set_size(w, h);
        this.box.set_position(Math.round((m.width - w) / 2), Math.round((m.height - h) / 2));
        this.box.remove_all_transitions();
        this.box.set({opacity: 0, translation_y: 30});
        this.box.ease({opacity: 255, translation_y: 0, duration: 200, mode: Clutter.AnimationMode.EASE_OUT_QUINT});
        this.root.grab_key_focus();
        this._kaydir.vadjustment.value = 0;
        if (yer === 'simge') {
            // satırların yeri ilk yerleşimden sonra belli olur
            const git = () => (this._kaydir.vadjustment.value = this._simgeBolum.get_allocation_box().y1);
            const id = this._simgeBolum.connect('notify::allocation', () => {
                this._simgeBolum.disconnect(id);
                global.compositor.get_laters().add(Meta.LaterType.BEFORE_REDRAW, () => {
                    if (this.isOpen)
                        git();
                    return false;
                });
            });
        }
        return true;
    }

    // sürgü sürüklenirken her adımda bütün pencereler yeniden boyutlanmasın: kısa bir bekleme
    _koy(k, v, hemen = true) {
        conf[k] = v;
        if (this._id)
            GLib.source_remove(this._id);
        this._id = GLib.timeout_add(GLib.PRIORITY_DEFAULT, hemen ? 10 : 90, () => {
            this._id = 0;
            confYaz({});
            this._degisti();
            return GLib.SOURCE_REMOVE;
        });
    }

    _bolum(ad) {
        const l = new St.Label({text: ad, style_class: 'win-ayar-bolum'});
        this._liste.add_child(l);
        return l;
    }

    _satir(ad, alt, denetim) {
        const s = new St.BoxLayout({style_class: 'win-ayar-satir', x_expand: true});
        const y = new St.BoxLayout({orientation: V, x_expand: true, y_align: ORTA});
        y.add_child(new St.Label({text: ad}));
        if (alt) {
            const l = new St.Label({text: alt, style_class: 'win-row-sub'});
            l.clutter_text.set({line_wrap: true, ellipsize: 0});
            y.add_child(l);
        }
        s.add_child(y);
        denetim.y_align = ORTA;
        s.add_child(denetim);
        this._liste.add_child(s);
    }

    // yan yana düğmeler: biri seçili
    _secim(ad, alt, k, simdiki, secenek) {
        const kutu = new St.BoxLayout({style_class: 'win-segment'});
        const btn = secenek.map(([deger, yazi]) => {
            const b = new St.Button({label: yazi, can_focus: true, checked: deger === simdiki, style_class: 'win-segment-oge'});
            b.connect('clicked', () => {
                btn.forEach(o => (o.checked = o === b));
                if (typeof k === 'function')
                    k(deger);
                else
                    this._koy(k, deger);
                if (k === 'yan')
                    this._hizaAd();
            });
            kutu.add_child(b);
            return b;
        });
        this._satir(ad, alt, kutu);
        return btn;
    }

    _surgu(ad, alt, k, deger, [a, b], birim) {
        const kutu = new St.BoxLayout({style_class: 'win-ayar-surgu'});
        const s = new Slider((deger - a) / (b - a));
        s.set({width: 190, y_align: ORTA, accessible_name: ad});
        const y = new St.Label({text: `${deger}${birim}`, style_class: 'win-ayar-deger', y_align: ORTA});
        s.connect('notify::value', () => {
            const v = Math.round(a + s.value * (b - a));
            y.text = `${v}${birim}`;
            if (v !== conf[k] && !this._izle)
                this._koy(k, v, false);
            // ayrıca seçilmemişse simge boyu çubukla birlikte değişir
            if (k === 'kalin' && !conf.simgeBoy)
                this._simgeSurgu?.(simgeBoy());
        });
        if (k === 'simgeBoy') {
            this._simgeSurgu = v => {
                this._izle = true;
                s.value = (v - a) / (b - a);
                this._izle = false;
            };
        }
        kutu.add_child(s);
        kutu.add_child(y);
        this._satir(ad, alt, kutu);
    }

    _anahtar(ad, alt, k) {
        this._acKapa(ad, alt, !!conf[k], v => this._koy(k, v));
    }

    // sağdaki bir simge: kapalıysa anahtarı conf.tepsiGizli'de durur
    _simge(ad, alt, k) {
        this._acKapa(ad, alt, !conf.tepsiGizli.includes(k),
            v => this._koy('tepsiGizli', [...conf.tepsiGizli.filter(x => x !== k), ...v ? [] : [k]]));
    }

    _acKapa(ad, alt, acik, fn) {
        const an = new PopupMenu.Switch(acik);
        an.reactive = false;        // tıklamayı saran düğme alır
        const b = new St.Button({can_focus: true, style_class: 'win-ayar-anahtar', child: an, accessible_name: ad});
        b.connect('clicked', () => {
            an.state = !an.state;
            fn(an.state, () => b.get_stage() && (an.state = !an.state));
        });
        this._satir(ad, alt, b);
    }

    _hizaAd() {
        if (this._hiza)
            this._hiza[1].label = dikey() ? cev('Üstte') : cev('Solda');
    }

    // kapandıktan sonra satırlar bellekte durmaz
    _bosal() {
        this._parcaDur();
        this._liste.destroy_all_children();
        this._hiza = this._simgeSurgu = this._simgeBolum = null;
    }

    _parcaDur() {
        if (this._parcaId)
            GLib.source_remove(this._parcaId);
        this._parcaId = 0;
    }

    // parca: görünen ilk bölümler hemen, aşağıdakiler sonraki karelerde
    _doldur(parca = false) {
        this._bosal();
        const is = [() => this._cubukSatir(), () => this._ogeSatir(), () => this._sagdakiler(), () => this._pencereler(), () => this._sifirla()];
        is.shift()();
        if (!parca) {
            is.forEach(f => f());
            return;
        }
        this._parcaId = GLib.timeout_add(GLib.PRIORITY_DEFAULT_IDLE, 16, () => {
            is.shift()();
            if (is.length)
                return GLib.SOURCE_CONTINUE;
            this._parcaId = 0;
            return GLib.SOURCE_REMOVE;
        });
    }

    _cubukSatir() {
        this._bolum(cev('Konum'));
        this._secim(cev('Ekrandaki yeri'), '', 'yan', conf.yan,
            [['alt', cev('Alt')], ['ust', cev('Üst')], ['sol', cev('Sol')], ['sag', cev('Sağ')]]);
        if (!mod.on) {
            this._hiza = this._secim(cev('Simgelerin yeri'), '', 'hiza', conf.hiza === 'sol' ? 'sol' : 'orta', [['orta', cev('Ortada')], ['sol', '']]);
            this._hizaAd();
        }
        this._anahtar(cev('Otomatik gizle'), cev('Fareyi ekranın kenarına götürünce görünür.'), 'gizle');
        this._bolum(cev('Boyut'));
        this._surgu(cev('Çubuğun kalınlığı'), '', 'kalin', kalinlik(), KALIN, ' px');
        this._surgu(cev('Simge boyu'), '', 'simgeBoy', simgeBoy(), SIMGE, ' px');
        this._bolum(cev('Görünüş'));
        this._surgu(cev('Saydamlık'), '', 'saydam', saydamlik(this._koyu), [0, 100], '%');
        this._anahtar(cev('Arkasını bulanıklaştır'), '', 'bulanik');
    }

    _ogeSatir() {
        this._bolum(cev('Öğeler'));
        this._secim(cev('Arama'), dikey() ? cev('Yandaki çubukta arama kutusu simge olarak görünür.') : '', 'arama', conf.arama,
            [['kutu', cev('Kutu')], ['simge', cev('Simge')], ['yok', cev('Gizli')]]);
        this._anahtar(cev('Görev Görünümü düğmesi'), '', 'gorevDugme');
        if (!mod.on)
            this._anahtar(cev('Widget düğmesi'), '', 'panoDugme');
        this._bolum(cev('Uygulama düğmeleri'));
        this._anahtar(cev('Adları simgenin yanında göster'), cev('Her pencere ayrı düğme olur.'), 'ayriDugme');
        this._anahtar(cev('Sayı ve ilerleme'), cev('Okunmamış bildirim sayısı ile indirme ve kopyalama ilerlemesi simgede görünür.'), 'rozet');
        this._anahtar(cev('Öteki ekranlarda da göster'), '', 'ekCubuk');
        this._secim(cev('Öteki ekranlardaki uygulamalar'), '', 'ekUyg', conf.ekUyg, [['hep', cev('Hepsi')], ['orada', cev('O ekrandakiler')]]);
    }

    _sifirla() {
        const sifir = new St.Button({style_class: 'win-start-more', label: cev('Varsayılana dön'), can_focus: true, x_align: Clutter.ActorAlign.START});
        sifir.connect('clicked', () => {
            Object.assign(conf, CUBUK, PENCERE);
            this._koy('hiza', CUBUK.hiza);
            this._doldur();
        });
        this._liste.add_child(sifir);
    }

    _sagdakiler() {
        const t = this._win.tepsi;
        this._simgeBolum = this._bolum(cev('Sağdaki simgeler'));
        this._surgu(cev('Simge boyu'), '', 'tepsiBoy', tepsiBoy(), boylar(), ' px');
        this._surgu(cev('Simgelerin arası'), cev('Ağ, ses ve pil gibi sistem simgeleri'), 'tepsiAra', tepsiAra(), ARA, ' px');
        this._surgu(cev('Yazı boyu'), cev('Saat, tarih ve pil yüzdesi'), 'saatBoy', saatBoy(), yazilar(), ' px');
        this._bolum(cev('Görünecek simgeler'));
        for (const {k, ad, alt} of t.sistem()) {
            this._simge(ad, alt, k);
            if (k === 'pil')
                this._acKapa(cev('Pil yüzdesi'), '', t.yuzde, v => (t.yuzde = v));
        }
        this._simge(cev('Saat'), '', 'saat');
        this._anahtar(cev('Saatte tarih'), '', 'tarih');
        this._anahtar(cev('Saatte saniye'), '', 'saniye');
        this._simge(cev('Bildirimler'), '', 'zil');
        this._simge(cev('Masaüstünü göster'), cev('En sondaki ince şerit'), 'serit');
        const ayri = t.ayri(this._win._digerSimgeler());
        if (!ayri.length)
            return;
        this._bolum(cev('Uygulama ve eklenti simgeleri'));
        for (const {k, ad, yer, alt} of ayri) {
            this._secim(ad, alt, v => {
                conf.tepsiHep = [...conf.tepsiHep.filter(x => x !== k), ...v === 'hep' ? [k] : []];
                this._koy('tepsiYok', [...conf.tepsiYok.filter(x => x !== k), ...v === 'yok' ? [k] : []]);
            }, yer, [['hep', cev('Her zaman')], ['ok', cev('Okla açılır')], ['yok', cev('Gizli')]]);
        }
    }

    _pencereler() {
        this._bolum(cev('Pencereler'));
        this._anahtar(cev('Yaslayınca öteki pencereleri öner'), cev('Boş kalan yere hangi pencerenin geleceğini seçersin.'), 'yaslaYardim');
        this._anahtar(cev('Büyüt düğmesinde düzenler'), cev('Fareyi büyüt düğmesinin üzerinde bekletince yerleşimler açılır.'), 'buyutKart');
        this._anahtar(cev('Sallayınca ötekileri küçült'), cev('Pencereyi başlığından tutup salla; yeniden sallayınca geri gelirler.'), 'salla');
        this._bolum(cev('Uygulamalar'));
        this._anahtar(cev('Flatpak uygulamaları'), cev('Windows renklerini kullansınlar diye tema dosyasını okumalarına izin verilir. Yeni açılanlarda geçerli olur.'), 'flatpak');
        this._acKapa(cev('Brave, Chrome, Edge'), cev('Sekme çubuğu sistemin renklerini kullanır. Önce tarayıcıyı kapat.'), conf.tarayici,
            (v, geri) => tarayici(v, oldu => oldu || geri()));
        this._bolum(cev('Sesler'));
        this._anahtar(cev('Bildirim sesi'), cev('Sistem sesleri GNOME ayarlarından kapalıysa çalmaz.'), 'bildirimSesi');
    }

    koyu(v) {
        this._koyu = v;
    }

    destroy() {
        this._parcaDur();
        if (this._id) {
            // sürgü bırakılır bırakılmaz eklenti yenilendi: son değer kaybolmasın (çubuk zaten kalkıyor)
            GLib.source_remove(this._id);
            confYaz({});
        }
        this._id = 0;
        super.destroy();
    }
};
