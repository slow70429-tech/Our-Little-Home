Our Little Home V2.0
先在舊版設定匯出備份，再將 index.html、manifest.json、icon.svg、sw.js 覆蓋 GitHub 專案根目錄。原本本機儲存鍵不變。
雲端：建立獨立 Google 試算表，擴充功能 > Apps Script，貼入 Code.gs。專案設定 > 指令碼屬性新增 SHEET_ID（試算表網址 /d/ 後的 ID）及 HOME_SECRET（自行產生至少 16 字元的隨機密鑰）。部署 > 新增部署 > 網頁應用程式，以自己身分執行，存取權限任何人。複製 /exec 網址至 APP 設定，兩台手機輸入相同密鑰。不要將密鑰放入 GitHub。首次同步先用有完整資料的手機。第二台若有不同資料，先備份再採用雲端。同步採版本檢查，不自動合併衝突。密鑰存在各裝置瀏覽器，勿在公用電腦使用。資料存為 HomeData 工作表的 JSON 快照，上限 45000 字元，非逐筆表格。尚未實際部署測試 Google 跨來源連線。
