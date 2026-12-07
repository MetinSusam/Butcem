# Ana sayfa ve sekmeler (FAZ 1 - ekran iskeleti)

Bu zip'in `src` ve `app` klasörlerini proje köküne kopyalayın.
Önceki paketlerdeki dosyaların üzerine yazar (src/domain/index.ts dahil).

## 1. Bağımlılık ve giriş noktası

Expo Router'ın giriş noktası olması için:

    npm.cmd pkg set main="expo-router/entry"
    Remove-Item App.tsx, index.ts

## 2. Testler

    npm.cmd test

## 3. Uygulamayı çalıştırma

    npx.cmd expo start -c

Telefondaki Expo Go ile QR kodu okutun. `-c` önbelleği temizler; route dosyaları değiştiğinde faydalıdır.
