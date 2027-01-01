# GNOME için Windows 11 görünümü

*[English](README.md)*

Bütün masaüstünü Windows 11'e benzeten bir GNOME eklentisi. Kurunca masaüstü Windows 11 olur, kapatınca her şey eski haline döner.

![Başlat menüsü](ekran/baslat.jpg)

Bu resmi olmayan bir hayran projesidir, Microsoft ile hiçbir bağı yoktur. Duvar kağıdı, simgeler ve imleçler bu proje için çizildi, Windows'tan kopyalanan bir şey yoktur. Yazı tipi, Microsoft'un açık lisansla yayınladığı Selawik'tir.

## Neler değişiyor

- **Görev çubuğu**: uygulamalar ve pencere önizlemeleri, arama kutusu, görev görünümü, sistem tepsisi, saat ve bildirim merkezi. Alta, üste, sola ya da sağa alabilir; kalınlığını, simge boyunu ve saydamlığını ayarlayabilir, kendiliğinden gizletebilirsin. İkinci ekranda da görünür; okunmamış sayısı ile indirme ilerlemesi simgede, istersen pencere adları simgenin yanında durur. Uygulamaya sağ tıklayınca son dosyaları çıkar
- **Başlat menüsü**: uygulamalarda, ayarlarda ve ev klasöründeki bütün dosyalarda arama, birini öbürünün üstüne sürükleyerek klasör yapma, sabitlenmiş uygulamalar, tüm uygulamalar, son dosyalar, güç düğmesi
- Windows 11 düzeninde **Hızlı Ayarlar ve takvim**; Wi-Fi, ses ve güç kendi sayfasında açılır. Ses sayfasında her uygulamanın sesi ayrı, takvimin altında odak oturumu
- **Widget paneli**, on iki widget: hava durumu, takvim, sistem, yapılacaklar, not, çalan parça, dünya saati, zamanlayıcı, hesap makinesi, fotoğraflar, son dosyalar ve telefon. Ekle, kaldır, sürükle, ayarla
- **Masaüstü simgeleri**: açma, taşıma, toplu seçme, yeniden adlandırma, kaldırma, sağ tık menüsü
- **Pencere yerleştirme**: pencereyi üst kenara sürükleyince ya da büyüt düğmesinin üzerinde bekleyince düzenler. Yaslayınca kalan yer için öteki pencereleri önerir, birlikte yaslananlar grup olarak geri açılır. Pencereyi sallayınca ötekiler küçülür
- GNOME'un genel bakışı yerine **Görev Görünümü**, üç parmakla kaydırınca da
- **Sistem uygulamaları**: Ayarlar, Dosyalar, Metin Düzenleyici, Hesap Makinesi ve Terminal Windows'taki karşılıklarına benzer
- **Kilit ekranı, duvar kağıdı, simgeler, imleç ve yazı tipi**
- **Sesle yazma ve canlı altyazı**: tanıma bilgisayarının içinde yapılır
- **Sesler**: bu proje için hazırlanmış kısa bildirim ve uyarı sesleri
- **Yedi dil**: Türkçe, English, Deutsch, Nederlands, Français, Español, Português

Açık ve koyu görünüm Hızlı Ayarlar'daki Koyu tema düğmesini izler. Kendi duvar kağıdını seçersen o kalır.

| | |
|---|---|
| ![Dosya Gezgini](ekran/dosya.jpg) | ![Ayarlar](ekran/ayar.jpg) |
| ![Hızlı Ayarlar](ekran/hizli.jpg) | ![Görev Görünümü](ekran/gorev.jpg) |
| ![Widget'lar](ekran/widget.jpg) | ![Görev çubuğu ayarları, çubuk solda](ekran/cubuk.jpg) |

## Kurulum

**[Windows11-Kurulum.zip dosyasını indir](https://github.com/tarikoranje-alt/windows11-gnome/releases/latest/download/Windows11-Kurulum.zip)**

1. İnen dosyaya çift tıkla, yanında **Windows11-Kurulum.AppImage** çıkar.
2. Ona da çift tıkla, dilini seç, **Şimdi kur** de.
3. **Oturumu kapat** de. Yeniden girince Windows 11 gelmiş olur.

Ya da bu tek satırı terminale yapıştır, aynı pencere açılır:

```
curl -fsSL https://raw.githubusercontent.com/tarikoranje-alt/windows11-gnome/main/kur.sh | bash
```

![Kurulum penceresi](ekran/kurulum.jpg)

GNOME 46, 47, 48, 49, 50 ve 51'de çalışır (Ubuntu 24.04–26.04, Zorin OS 18, Fedora 40 ve sonrası, Debian 13): dosya hepsi için aynıdır, sürümünü kurucu kendi bulur. Bilgisayarda Görev Yöneticisi (GNOME Sistem İzleyicisi) yoksa onu da yükler, parolanı yalnızca bunun için sorar. Güncellemek ya da kaldırmak için aynı pencereyi yeniden aç; kaldırınca eski ayarların geri gelir.

Bu deponun bir kopyasından penceresiz kurmak için `./install.sh`, kaldırmak için `./kaldir.sh`.

## Klavye kısayolları

Windows'un kısayolları burada da çalışır. Win, Super tuşudur.

| Tuşlar | |
|---|---|
| Win | Başlat |
| Win + S, Q, C | Arama |
| Win + 1 … 0 | Görev çubuğundaki o uygulamayı aç ya da ona geç. Shift ile yeni pencere, Ctrl ile son pencere, Alt ile menüsü |
| Win + T, Win + B | Görev çubuğunda ya da sistem tepsisinde klavyeyle gez |
| Win + A, N, W | Hızlı Ayarlar, bildirimler, widget'lar |
| Win + X | Başlat'ın sağ tık menüsü |
| Win + R | Çalıştır |
| Win + V | Pano geçmişi: yazılar ve resimler, iğnelenebilir |
| Win + . ya da ; | Emoji, kaomoji ve GIF paneli |
| Win + H | Sesle yazma |
| Win + Ctrl + L | Canlı altyazı |
| Win + Alt + B | HDR'yi aç ya da kapat (destekleyen ekranlarda) |
| Win + E, I, U, K | Dosyalar, Ayarlar, Erişilebilirlik, Ekranlar |
| Win + Pause | Bilgisayar hakkında |
| Win + ok tuşları | Büyüt, küçült, yanlara ve köşelere yasla |
| Win + Alt + ↑ ↓ | Üst ya da alt yarıya yasla |
| Win + Shift + ↑ ↓ | Boydan uzat, eski boyuna döndür |
| Win + Shift + ← → | Öbür ekrana taşı |
| Win + Shift + Enter | Tam ekran |
| Win + Z | Yerleşim şablonları |
| Win + D, M, Shift + M | Masaüstünü göster, tümünü küçült, geri aç |
| Win + Home | Etkin pencere dışındakileri küçült |
| Win + , | Basılı tuttukça masaüstüne bak |
| Win + Tab | Görev Görünümü |
| Win + Ctrl + D, F4, ← → | Masaüstü ekle, kapat, değiştir |
| PrtSc, Win + Shift + S | Ekran alıntısı |
| Win + PrtSc | Bütün ekranı kaydet |
| Win + Shift + R, Win + G | Ekran kaydı |
| Win + artı, eksi, Esc | Büyüteç: yaklaş, uzaklaş, kapat |
| Win + Ctrl + Enter, O, C | Ekran okuyucu, ekran klavyesi, gri tonlama |
| Win + Ctrl + V | Ses çıkışı |
| Win + Alt + K | Mikrofonu kapat ya da aç |
| Win + Space | Sonraki klavye düzeni. Ctrl ile önceki kullanılan |
| Win + P, L, O | Ekran seçimi, kilit, döndürme kilidi |
| Ctrl + Shift + Esc | Görev Yöneticisi |
| Ctrl + Alt + Del | Güvenlik ekranı |
| Alt + F4 | Pencereyi kapat; masaüstündeyken bilgisayarı kapat |
| Dosyalar: F3, F4, Alt + D, Backspace | Arama, adres çubuğu, geri |

Bir tuşu sen ya da başka bir eklenti zaten kullanıyorsa seninki kalır, bu atlanır.

GNOME'da karşılığı olmayanlar yok: Recall (Win + J) ve Ctrl + Shift ile yönetici olarak açma.

## İnternet kullanımı

Eklenti kendi başına yalnızca hava durumu için internete bağlanır (GNOME'un kendi hizmetiyle, şehir seçtiysen). Bunların dışında yalnızca sen isteyince:

- **Sesle yazma ve altyazı**: dil paketini (yaklaşık 40 MB, [Vosk](https://alphacephei.com/vosk/), Apache 2.0) ilk kullanımda sorarak bir kez indirir. Sesin dışarı gönderilmez. Tanıma küçük bir modelle yapılır, yanlış anladığı sözcükler olur.
- **GIF araması**: yazdığın sözcüğü Wikimedia Commons'a, o yanıt vermezse Openverse'e gönderir.
- **Telefon**: telefonla bağlantıyı [GSConnect](https://extensions.gnome.org/extension/1319/gsconnect/) ya da KDE Connect kurar.

## Bilmekte yarar var

- Flatpak uygulamaları Windows renklerini alsın diye tema dosyasını okumalarına izin verilir (`xdg-config/gtk-4.0`, `gtk-3.0`, salt okunur). Görev çubuğu ayarlarından kapatılabilir, kaldırınca geri alınır.
- Brave, Chrome ve Edge'in sekme çubuğu istersen sistem renklerini kullanır (ayarlarda, başlangıçta kapalı). Steam gibi kendi arayüzünü çizen uygulamalar değiştirilemez.
- Pano geçmişinde parola yöneticilerinin gizli diye işaretledikleri tutulmaz. İğnelediklerin diskte durur, gerisi oturum kapanınca silinir.
- Görev çubuğunun yerini ve boyunu değiştirmek için boş yerine sağ tıkla, **Görev çubuğu ayarları**'nı seç.
- Görev çubuğunun sağında hangi simgelerin görüneceğini ve boylarını seçmek için saate ya da ağ, ses, pil simgelerine sağ tıkla, **Simge ayarları**'nı seç. Mikrofon, kamera ve ekran paylaşımı uyarıları her zaman görünür.
- **Masaüstünden kaldır** yalnızca simgeyi masaüstünden alır. Dosyan Masaüstü klasöründe durur, masaüstünün **Görünüm** menüsünden geri gelir. Dosyayı gerçekten silmek için **Çöp kutusuna taşı**'yı seç.
- Dili sonradan değiştirmek için görev çubuğunun boş yerine sağ tıkla. Takvim ve uygulamaların içi gibi GNOME'dan gelen yazılar bilgisayarının dilinde kalır.
- Uygulama düzenleri yalnızca tanınan sürümlerin arayüz dosyalarını değiştirir. Bir uygulama güncellenip dosyası değişirse o uygulama kendi düzeninde, Windows 11 renkleriyle açılır.
- Fedora ve GNOME 50 üzerinde yapıldı. GNOME 46, 47, 48, 49 ve 51 ile de (kapsayıcı içinde) denendi.
- GNOME 46–49'da Sistem İzleyicisi gibi birkaç uygulama kendi düzeninde kalır, yalnızca Windows renklerini alır.

## Dosyalar

- `extension/`: yükleyici, yeni sürüme oturum kapatmadan geçer
- `core/core.js`: görünümü açar kapatır, asıl ayarları saklar
- `core/pencereler.js`, `paneller.js`, `masaustu.js`, `gorev.js`: görev çubuğu ve Başlat, paneller, masaüstü, Görev Görünümü
- `core/cubuk.js`, `tepsi.js`, `cubuk-ayar.js`: görev çubuğunun yeri ve boyu, sağdaki simgeler, ayar penceresi
- `core/pano.js`, `widgetlar.js`: widget paneli ve widget'lar
- `core/dugmeler.js`, `rozet.js`, `ek-cubuk.js`: uygulama düğmeleri, sayı ve ilerleme, öteki ekranların çubuğu
- `core/yasla.js`: pencere yaslama, öneri, gruplar, sallama
- `core/klasor.js`, `ara.js`, `ara.py`: Başlat klasörleri ve dosya araması
- `core/kisayol.js`, `kutular.js`, `ifade.js`: klavye kısayolları; Çalıştır, emoji, pano ve güvenlik pencereleri
- `core/karistirici.js`, `odak.js`, `sesler.js`, `hdr.js`, `telefon.js`: ses karıştırıcı, odak oturumu, sesler, HDR, telefon
- `core/dikte.js`, `ses.py`: sesle yazma ve canlı altyazı
- `core/dis.js`, `tarayici.py`: Flatpak uygulamaları ve tarayıcılar
- `core/emoji.txt`: Unicode CLDR'den emoji adları (© Unicode, Inc., Unicode License v3)
- `core/win-uyg.py`: sistem uygulamalarını düzenler
- `core/dil.txt`, `kurulum/dil.txt`: çeviriler, her satır bir yazı
- `kurulum/`: kurulum penceresi ve indirilen paketi yapan `paket.py`
- `tools/`: duvar kağıdını, simgeleri ve biçimleri üreten betikler

Yazı tipi Selawik'tir (© Microsoft, SIL Open Font License 1.1, `core/yazi/LISANS.txt`).
