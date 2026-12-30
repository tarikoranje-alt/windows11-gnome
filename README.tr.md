# GNOME için Windows 11 görünümü

*[English](README.md)*

Bütün masaüstünü Windows 11'e benzeten bir GNOME eklentisi. Seçilecek bir şey yok: kurunca masaüstü Windows 11 olur, kapatınca her şey eski haline döner.

![Başlat menüsü](ekran/baslat.jpg)

Bu resmi olmayan bir hayran projesidir, Microsoft ile hiçbir bağı yoktur. Duvar kağıdı, simgeler ve imleçler bu proje için çizildi, Windows'tan kopyalanan bir şey yoktur. Yazı tipi, Microsoft'un açık lisansla yayınladığı Selawik'tir.

## Neler değişiyor

- **Görev çubuğu**: ortalanmış uygulamalar, pencere önizlemeleri, arama kutusu, görev görünümü, sistem tepsisi, saat ve bildirim merkezi
- **Başlat menüsü**: arama, sabitlenmiş uygulamalar, tüm uygulamalar, son dosyalar, güç düğmesi
- Windows 11 düzeninde **Hızlı Ayarlar, takvim ve widget panosu**; Wi-Fi, ses ve güç kendi sayfasında açılır
- **Masaüstü simgeleri**: açma, taşıma, toplu seçme, yeniden adlandırma, silme, sağ tık menüsü
- **Pencere yerleştirme**: pencereyi üst kenara sürükleyince ya da `Super + Z` ile düzenler
- GNOME'un genel bakışı yerine **Görev Görünümü**, üç parmakla kaydırınca da
- **Sistem uygulamaları**: Ayarlar, Dosyalar, Metin Düzenleyici, Hesap Makinesi ve Terminal Windows'taki karşılıklarına benzer
- **Kilit ekranı, duvar kağıdı, simgeler, imleç ve yazı tipi**
- **Yedi dil**: Türkçe, English, Deutsch, Nederlands, Français, Español, Português

Açık ve koyu görünüm Hızlı Ayarlar'daki Koyu tema düğmesini izler. Kendi duvar kağıdını seçersen o kalır.

| | |
|---|---|
| ![Dosya Gezgini](ekran/dosya.jpg) | ![Ayarlar](ekran/ayar.jpg) |
| ![Hızlı Ayarlar](ekran/hizli.jpg) | ![Görev Görünümü](ekran/gorev.jpg) |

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

GNOME 48, 49, 50 ve 51'de çalışır: dosya hepsi için aynıdır, sürümünü kurucu kendi bulur. Bilgisayarda Görev Yöneticisi (GNOME Sistem İzleyicisi) yoksa onu da yükler, parolanı yalnızca bunun için sorar. Güncellemek ya da kaldırmak için aynı pencereyi yeniden aç; kaldırınca eski ayarların geri gelir.

Bu deponun bir kopyasından penceresiz kurmak için `./install.sh`, kaldırmak için `./kaldir.sh`.

## Bilmekte yarar var

- Dili sonradan değiştirmek için görev çubuğunun boş yerine sağ tıkla. Takvim ve uygulamaların içi gibi GNOME'dan gelen yazılar bilgisayarının dilinde kalır.
- Uygulama düzenleri yalnızca tanınan sürümlerin arayüz dosyalarını değiştirir. Bir uygulama güncellenip dosyası değişirse o uygulama kendi düzeninde, Windows 11 renkleriyle açılır.
- Fedora ve GNOME 50 üzerinde yapıldı. Fedora'nın GNOME 48, 49 ve 51 sürümleriyle de (kapsayıcı içinde) denendi.
- GNOME 48 ve 49'da Sistem İzleyicisi gibi birkaç uygulama kendi düzeninde kalır, yalnızca Windows renklerini alır.

## Dosyalar

- `extension/`: yükleyici, yeni sürüme oturum kapatmadan geçer
- `core/core.js`: görünümü açar kapatır, asıl ayarları saklar
- `core/pencereler.js`, `paneller.js`, `masaustu.js`, `gorev.js`, `pano.js`: görev çubuğu ve Başlat, paneller, masaüstü, Görev Görünümü, widget'lar
- `core/win-uyg.py`: sistem uygulamalarını düzenler
- `core/dil.txt`, `kurulum/dil.txt`: çeviriler, her satır bir yazı
- `kurulum/`: kurulum penceresi ve indirilen paketi yapan `paket.py`
- `tools/`: duvar kağıdını, simgeleri ve biçimleri üreten betikler

Yazı tipi Selawik'tir (© Microsoft, SIL Open Font License 1.1, `core/yazi/LISANS.txt`).
