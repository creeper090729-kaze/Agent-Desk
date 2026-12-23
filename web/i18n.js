'use strict'
const languages={'zh-CN':'简体中文','zh-TW':'繁體中文',en:'English',fr:'Français',ja:'日本語'}
let locale=Object.hasOwn(languages,localStorage.language)?localStorage.language:'zh-CN'
// Chinese source text, followed by English, French, Japanese and Traditional Chinese.
const translations={
  '语言':["Language","Langue","言語","語言"],
  '设置':["Settings","Paramètres","設定","設定"],
  '新建任务':["New task","Nouvelle tâche","新しいタスク","新增任務"],
  '搜索对话':["Search chats","Rechercher","会話を検索","搜尋對話"],
  '收起侧栏':["Hide sidebar","Masquer le volet","サイドバーを閉じる","收合側欄"],
  '展开侧栏':["Show sidebar","Afficher le volet","サイドバーを開く","展開側欄"],
  '切换主题':["Switch theme","Changer de thème","テーマを切り替える","切換主題"],
  '连接中':["Connecting…","Connexion…","接続中","連線中"],
  '本地已连接':["Connected locally","Connexion locale","ローカル接続中","已連線至本機"],
  '连接中断':["Disconnected","Déconnecté","接続が切れました","連線中斷"],
  '快捷键':["Keyboard shortcuts","Raccourcis clavier","キーボードショートカット","快速鍵"],
  '今天想做点什么？':["What would you like to do today?","Que souhaitez-vous faire aujourd’hui ?","今日は何をしましょうか？","今天想做點什麼？"],
  '交互终端':["Interactive terminal","Terminal interactif","対話型ターミナル","互動式終端機"],
  '上一项':["Previous","Précédent","前の項目","上一項"],
  '下一项':["Next","Suivant","次の項目","下一項"],
  '确认':["Confirm","Confirmer","決定","確認"],
  '返回':["Back","Retour","戻る","返回"],
  '发送 Ctrl + C':["Send Ctrl + C","Envoyer Ctrl + C","Ctrl + C を送信","傳送 Ctrl + C"],
  '中断':["Interrupt","Interrompre","中断","中斷"],
  '描述你的任务，或输入 / 使用指令':["Describe a task or type / for commands","Décrivez une tâche ou tapez / pour les commandes","タスクを入力するか、/ でコマンドを表示","描述你的任務，或輸入 / 使用指令"],
  '任务内容':["Task description","Description de la tâche","タスクの内容","任務內容"],
  '切换模型':["Switch model","Changer de modèle","モデルを切り替え","切換模型"],
  '快捷指令':["Quick commands","Commandes rapides","クイックコマンド","快捷指令"],
  '指令':["Commands","Commandes","コマンド","指令"],
  '压缩上下文':["Compact context","Compacter le contexte","コンテキストを圧縮","壓縮上下文"],
  '压缩':["Compact","Compacter","圧縮","壓縮"],
  '发送':["Send","Envoyer","送信","傳送"],
  '直接启动交互式终端':["Start an interactive terminal","Lancer un terminal interactif","対話型ターミナルを起動","啟動互動式終端機"],
  '打开终端':["Open terminal","Ouvrir le terminal","端末を開く","開啟終端機"],
  '审查代码':["Review code","Revoir le code","コードレビュー","審查程式碼"],
  '修复问题':["Fix a bug","Corriger un bug","バグ修正","修復問題"],
  '了解项目':["Explore project","Explorer le projet","プロジェクトを理解","瞭解專案"],
  '关闭':["Close","Fermer","閉じる","關閉"],
  '服务已重启，请刷新页面':["Service restarted. Reload the page.","Service redémarré. Rechargez la page.","サービスが再起動しました。ページを再読み込みしてください。","服務已重新啟動，請重新整理頁面"],
  '操作失败':["Action failed","Échec de l’action","操作に失敗しました","操作失敗"],
  '运行中':["Running","En cours","実行中","執行中"],
  '已结束':["Ended","Terminé","終了","已結束"],
  '历史对话':["Chat history","Historique","会話履歴","歷史對話"],
  '暂无历史对话':["No conversations yet","Aucune conversation","会話履歴はありません","尚無歷史對話"],
  '筛选工具':["Filter by tool","Filtrer par outil","ツールで絞り込む","篩選工具"],
  '默认模型':["Default model","Modèle par défaut","既定のモデル","預設模型"],
  '继续对话，或点击上方恢复终端':["Continue chatting or resume the terminal above","Poursuivez la conversation ou reprenez le terminal ci-dessus","会話を続けるか、上のボタンで端末を再開","繼續對話，或點選上方恢復終端機"],
  '发送到终端，输入 / 使用指令':["Send to terminal or type / for commands","Écrivez au terminal ou tapez / pour les commandes","端末に送信、または / でコマンドを表示","傳送至終端機，輸入 / 使用指令"],
  '恢复并发送':["Resume and send","Reprendre et envoyer","再開して送信","恢復並傳送"],
  '恢复终端':["Resume terminal","Reprendre le terminal","端末を再開","恢復終端機"],
  '结束':["Stop","Arrêter","終了","結束"],
  '终端运行中':["Terminal running","Terminal actif","端末を実行中","終端機執行中"],
  '正在读取对话…':["Loading conversation…","Chargement de la conversation…","会話を読み込み中…","正在讀取對話…"],
  '未找到可展示的消息，可直接恢复终端。':["No messages to display. You can resume the terminal.","Aucun message à afficher. Vous pouvez reprendre le terminal.","表示できるメッセージはありません。端末を再開できます。","沒有可顯示的訊息，可直接恢復終端機。"],
  '未安装':["Not installed","Non installé","未インストール","尚未安裝"],
  '请安装 CLI 并登录，然后重启 Agent Desk。已有对话仍可查看。':["Install the CLI, sign in and restart Agent Desk. You can still read previous chats.","Installez le CLI, connectez-vous et redémarrez Agent Desk. Les conversations restent accessibles.","CLI をインストールし、ログインしてから Agent Desk を再起動してください。以前の会話は引き続き閲覧できます。","請安裝 CLI 並登入，然後重新啟動 Agent Desk。仍可查看既有對話。"],
  '知道了':["Got it","Compris","了解","知道了"],
  '沿用原模型':["Keep current model","Garder le modèle actuel","現在のモデルを使用","沿用原模型"],
  '自定义模型':["Custom model","Modèle personnalisé","カスタムモデル","自訂模型"],
  '会话状态':["Session status","État de la session","セッション状態","工作階段狀態"],
  '上下文用量':["Context usage","Contexte utilisé","コンテキスト使用量","上下文用量"],
  '中断当前操作':["Interrupt action","Interrompre l’action","現在の操作を中断","中斷目前操作"],
  '选择模型':["Select model","Choisir un modèle","モデルを選択","選擇模型"],
  '工作目录':["Working folder","Dossier de travail","作業フォルダー","工作目錄"],
  '请先打开或恢复终端':["Open or resume a terminal first","Ouvrez ou reprenez un terminal d’abord","先に端末を開くか再開してください","請先開啟或恢復終端機"],
  '上一级':["Parent folder","Dossier parent","上のフォルダー","上一層"],
  '选择工作目录':["Choose working folder","Choisir le dossier de travail","作業フォルダーを選択","選擇工作目錄"],
  '目录路径':["Folder path","Chemin du dossier","フォルダーのパス","目錄路徑"],
  '取消':["Cancel","Annuler","キャンセル","取消"],
  '选择此目录':["Use this folder","Utiliser ce dossier","このフォルダーを使用","選擇此目錄"],
  '搜索标题、工具或工作目录':["Search titles, tools or folders","Rechercher un titre, un outil ou un dossier","タイトル、ツール、フォルダーを検索","搜尋標題、工具或工作目錄"],
  '没有匹配的会话':["No matching conversations","Aucun résultat","該当する会話はありません","沒有符合的對話"],
  '已检测到':["Available","Détecté","検出済み","已偵測到"],
  '未检测到':["Not found","Introuvable","未検出","未偵測到"],
  '直接使用各 CLI 的本机登录、配置与权限。历史来自本机的会话文件，关闭浏览器不会结束任务。':["Each CLI uses its local sign-in, settings and permissions. History comes from local session files. Tasks keep running when you close the browser.","Chaque CLI utilise ses propres identifiants, réglages et autorisations. L’historique est lu sur cet ordinateur. Fermer le navigateur n’arrête pas les tâches.","各 CLI のローカルのログイン情報、設定、権限を使用します。履歴はローカルのセッションファイルから読み込みます。ブラウザーを閉じてもタスクは続行されます。","使用各 CLI 的本機登入資訊、設定及權限。歷史記錄來自本機的工作階段檔案，關閉瀏覽器不會結束任務。"],
  '重新检测并刷新历史':["Rescan tools and history","Actualiser les outils et l’historique","ツールと履歴を再読み込み","重新偵測工具並更新歷史記錄"],
  '切换明暗主题':["Toggle light and dark mode","Changer de thème clair ou sombre","ライト・ダークモード切り替え","切換明暗主題"],
  '压缩上下文（终端内）':["Compact context (terminal)","Compacter le contexte (terminal)","コンテキストを圧縮（端末内）","壓縮上下文（終端機內）"],
  '打开、恢复或聚焦终端':["Open, resume or focus terminal","Ouvrir, reprendre ou activer le terminal","端末を開く・再開・フォーカス","開啟、恢復或聚焦終端機"],
  '聚焦输入框':["Focus input","Activer la zone de saisie","入力欄に移動","聚焦輸入框"],
  '切换侧栏':["Toggle sidebar","Afficher ou masquer le volet","サイドバーを切り替え","切換側欄"],
  '查看快捷键':["Show shortcuts","Afficher les raccourcis","ショートカット一覧","查看快速鍵"],
  '发送 / 换行':["Send / New line","Envoyer / Saut de ligne","送信 / 改行","傳送 / 換行"],
  '切换工具（新任务）':["Switch tool (new task)","Changer d’outil (nouvelle tâche)","ツール切り替え（新規タスク）","切換工具（新任務）"],
  '请审查当前工作目录中的代码变更，按严重程度列出潜在问题和改进建议。':["Review the code changes in this folder. List potential issues by severity and suggest improvements.","Examine les modifications du code dans ce dossier. Classe les problèmes potentiels par gravité et propose des améliorations.","作業フォルダー内のコード変更をレビューし、潜在的な問題と改善案を重大度順に挙げてください。","請審查目前工作目錄中的程式碼變更，依嚴重程度列出潛在問題及改善建議。"],
  '请帮我定位并修复以下问题：':["Help me identify and fix the following issue:","Aide-moi à identifier et à corriger le problème suivant :","次の問題の原因を特定し、修正してください。","請幫我找出並修復以下問題："],
  '请阅读当前项目，介绍主要功能、目录结构、技术栈和本地运行步骤。':["Explain this project’s main features, folder structure, tech stack and how to run it locally.","Présente les fonctionnalités du projet, sa structure, les technologies utilisées et les étapes pour le lancer en local.","このプロジェクトの主な機能、フォルダー構成、技術スタック、ローカルでの実行手順を説明してください。","請閱讀目前專案，介紹主要功能、目錄結構、技術堆疊和本機執行步驟。"],
  '在此新建任务':["New task here","Nouvelle tâche ici","ここで新規タスクを作成","在此新增任務"],
  '输入 CLI 支持的模型 ID':["Enter a model ID supported by the CLI","Saisissez un ID de modèle compatible avec le CLI","CLI 対応のモデル ID を入力","輸入 CLI 支援的模型 ID"],
  '使用模型':["Use model","Utiliser ce modèle","モデルを使用","使用模型"],
  '请填写有效的模型 ID':["Enter a valid model ID","Saisissez un ID de modèle valide","有効なモデル ID を入力してください","請輸入有效的模型 ID"],
  '结束当前终端？':["Stop this terminal?","Arrêter ce terminal ?","この端末を終了しますか？","結束目前終端機？"],
  '正在执行的任务会被中断，CLI 已保存的历史对话会保留。':["This interrupts the current task. Chats saved by the CLI will be kept.","La tâche en cours sera interrompue. Les conversations enregistrées par le CLI seront conservées.","実行中のタスクは中断されます。CLI に保存された会話は残ります。","執行中的任務將會中斷，CLI 已儲存的歷史對話會保留。"],
  '结束终端':["Stop terminal","Arrêter le terminal","端末を終了","結束終端機"],
  '已复制':["Copied","Copié","コピーしました","已複製"],
  '全部工具':["All tools","Tous les outils","すべてのツール","所有工具"],
  '已更新':["Updated","Mis à jour","更新しました","已更新"],
  '未知工具':["Unknown tool","Outil inconnu","不明なツール","未知工具"],
  '工作目录不存在，请选择有效的绝对路径':["Choose an existing folder with an absolute path.","Choisissez un dossier existant avec un chemin absolu.","存在する作業フォルダーを絶対パスで指定してください。","工作目錄不存在，請選擇有效的絕對路徑"],
  '模型 ID 无效':["Invalid model ID","ID de modèle invalide","無効なモデル ID","模型 ID 無效"],
  '启动文本无效或太长，请先打开终端再分段发送':["Invalid or long prompt. Open a terminal and send shorter messages.","Texte invalide ou trop long. Ouvrez le terminal et envoyez des messages plus courts.","入力が無効または長すぎます。端末を開いて分割して送信してください。","啟動文字無效或過長，請先開啟終端機再分段傳送"],
  '任务已结束':["Task ended","Tâche terminée","タスクは終了しました","任務已結束"],
  '终端暂不支持多行粘贴，请等 CLI 就绪后再试':["Multiline paste unavailable. Wait for the CLI to be ready.","Collage multiligne indisponible. Attendez que le CLI soit prêt.","複数行の貼り付けは CLI の準備が整ってから再試行してください。","終端機暫不支援多行貼上，請等 CLI 就緒後再試"],
  '未知操作':["Unknown action","Action inconnue","不明な操作","未知操作"],
  '找不到历史会话，请刷新列表':["Conversation not found. Refresh the list.","Conversation introuvable. Actualisez la liste.","会話が見つかりません。一覧を更新してください。","找不到歷史對話，請重新整理清單"],
  '请先关闭不再使用的终端':["Close unused terminals first","Fermez les terminaux inutilisés","未使用の端末を閉じてください","請先關閉不再使用的終端機"],
  '终端已断开，请刷新页面':["Terminal disconnected. Reload the page.","Terminal déconnecté. Rechargez la page.","端末が切断されました。ページを再読み込みしてください。","終端機已斷線，請重新整理頁面"],
  '请求过大':["Request too large","Requête trop volumineuse","リクエストが大きすぎます","請求過大"],
  '无法调整终端大小':["Cannot resize terminal","Impossible de redimensionner le terminal","端末のサイズを変更できません","無法調整終端機大小"],
  '终端已关闭':["Terminal closed","Terminal fermé","端末は閉じられました","終端機已關閉"],
  '终端':["Terminal","Terminal","ターミナル","終端機"],
}
function t(key){
  return translations[key]?.[['en','fr','ja','zh-TW'].indexOf(locale)]??key
}
// Capture only static markup before any user or terminal data is rendered.
const labels=[]
for(const el of document.querySelectorAll('body *:not(script)')){
  for(const node of el.childNodes){
    if(node.nodeType===Node.TEXT_NODE && translations[node.data]){
      const key=node.data
      labels.push(()=>node.data=t(key))
    }
  }
  for(const attr of ['title','aria-label','placeholder']){
    const [key,keys]=el.getAttribute(attr)?.split('  ')||[]
    if(translations[key])labels.push(()=>el.setAttribute(attr,t(key)+(keys?'  '+keys:'')))
  }
}
function translatePage(){
  document.documentElement.lang=locale
  for(const update of labels)update()
}
translatePage()
