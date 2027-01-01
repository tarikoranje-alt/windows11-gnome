// Eski GNOME sürümleri (46, 47) için uyum: ilk içe aktarılan modül, ötekiler yeni adlarla yazılır.
import Clutter from 'gi://Clutter';
import St from 'gi://St';
import {PACKAGE_VERSION} from 'resource:///org/gnome/shell/misc/config.js';

export const GNOME = parseInt(PACKAGE_VERSION);

// 48'den önce St.BoxLayout'un yönü 'vertical' (evet/hayır) ile veriliyordu
const pr = St.BoxLayout.prototype;
if (GNOME < 48 && !Object.hasOwn(pr, '_winYon')) {
    const V = Clutter.Orientation.VERTICAL, H = Clutter.Orientation.HORIZONTAL;
    const cevir = p => {
        if (!p || !('orientation' in p))
            return p;
        const {orientation, ...o} = p;
        return {...o, vertical: orientation === V};
    };
    const asil = pr._init;
    pr._winYon = true;
    pr._init = function (p, ...a) {
        return asil.call(this, cevir(p), ...a);
    };
    Object.defineProperty(pr, 'orientation', {
        configurable: true,
        get() {
            return this.vertical ? V : H;
        },
        set(v) {
            this.vertical = v === V;
        },
    });
}

// 47'den önce anahtarlar resimdi: arkasına renk verilince köşeleri dolu görünüyor, kendi resimlerimiz konur
export const ekCss = (dir, koyu) => GNOME >= 47 ? '' : `
.toggle-switch, .toggle-switch:hover { background-color: transparent; background-image: url("file://${dir}/simge/anahtar${koyu ? '-koyu' : ''}-kapali.svg"); }
.toggle-switch:checked, .toggle-switch:checked:hover { background-color: transparent; background-image: url("file://${dir}/simge/anahtar${koyu ? '-koyu' : ''}-acik.svg"); }
`;
