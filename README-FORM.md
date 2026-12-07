# Gelir / gider formu (FAZ 1)

Bu zip'in `src` ve `app` klasörlerini proje köküne kopyalayın (önceki paketlerdeki dosyaların üzerine yazar).

## Testler

    npm.cmd test

Yeni test dosyaları: src/utils/__tests__/date.test.ts (güncellendi), src/features/transactions/__tests__/transactionDraft.test.ts.

## Uygulama

    npx.cmd expo start -c

Açılışta veritabanı boşsa "Nakit" hesabı otomatik eklenir. Hesap yönetimi FAZ 2'de gelecek.

## Kullanım

- İşlemler sekmesinde "+ Yeni işlem": tür, tutar (örn. 1.250,50), tarih (GG.AA.YYYY), hesap, kategori, açıklama, not ve tekrarlama.
- Bir işleme dokunmak düzenlemeyi açar; uzun basmak silme onayı getirir.
- Transfer seçildiğinde gönderen ve alıcı hesap seçilir; kategori istenmez.
