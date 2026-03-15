const logEl = document.getElementById('log');

function appendLog(msg) {
    const time = new Date().toLocaleTimeString();
    logEl.textContent += `\n${time} - ${msg}`;
    logEl.scrollTop = logEl.scrollHeight;
}

function parseList(input) {
    return input.split(/[\s,]+/)
        .map(s => s.trim())
        .filter(Boolean);
}

async function copyToClipboard(text) {
    try {
        await navigator.clipboard.writeText(text);
        appendLog('📋 コピーしました');
    } catch (e) {
        appendLog('⚠️ コピー失敗: ' + e);
    }
}

// Python処理のJS版移植
async function oauth2(token) {
    const payload = {
        "permissions": "0",
        "authorize": true,
        "integration_type": 0,
        "location_context": {
            "guild_id": "10000",
            "channel_id": "10000",
            "channel_type": 10000
        },
        "dm_settings": {
            "allow_mobile_push": false
        }
    };

    // Note: Pythonでは "https://discord.com/oauth2/..." でしたが、
    // API叩く際は通常 /api/v9/ 経由なのでパスを補完しています（CORS対応のため）。
    const url = "https://discord.com/api/v9/oauth2/authorize?client_id=1482769588734136330&response_type=code&redirect_uri=https%3A%2F%2Fboost.ozeu.net%2F&scope=identify+guilds.join";
    
    let redirectUrl = null;

    // ステップ1: POSTリクエストによる認証
    for (let i = 0; i < 50; i++) {
        const response = await fetch(url, {
            method: 'POST',
            headers: {
                'Authorization': token,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(payload)
        });

        if (response.status === 429) {
            await new Promise(resolve => setTimeout(resolve, 2000));
            continue;
        }

        const responseJson = await response.json();
        
        if (response.status > 300) {
            throw new Error(JSON.stringify(responseJson));
        }

        redirectUrl = responseJson.location;
        if (!redirectUrl) {
            throw new Error("No redirect location found: " + JSON.stringify(responseJson));
        }
        break; // 成功したらループを抜ける
    }

    if (!redirectUrl) {
        throw new Error("Failed to get redirect URL after 50 attempts.");
    }

    // ステップ2: 取得したリダイレクト先へのGETリクエスト
    for (let i = 0; i < 50; i++) {
        const response = await fetch(redirectUrl, {
            method: 'GET'
        });

        if (response.status === 429) {
            await new Promise(resolve => setTimeout(resolve, 2000));
            continue;
        }

        if (response.status > 300) {
            const responseText = await response.text();
            throw new Error(responseText);
        }
        break; // 成功したらループを抜ける
    }

    return true; // エラー無く完了
}

// イベントリスナー設定
const startBtn = document.getElementById('startAuth');
const successArea = document.getElementById('successTokens');
const failedArea = document.getElementById('failedTokens');
const copySucc = document.getElementById('copySuccess');
const copyFail = document.getElementById('copyFailed');
const tokensInput = document.getElementById('tokens');

copySucc.addEventListener('click', () => copyToClipboard(successArea.value));
copyFail.addEventListener('click', () => copyToClipboard(failedArea.value));

startBtn.addEventListener('click', async () => {
    const tokens = parseList(tokensInput.value);
    
    if (!tokens.length) {
        appendLog('⚠️ トークンを入力してください');
        return;
    }

    // UI初期化
    startBtn.disabled = true;
    startBtn.textContent = '実行中...';
    startBtn.classList.add('loading');
    successArea.value = '';
    failedArea.value = '';
    logEl.textContent = '';
    appendLog('🟢 認証処理を開始します');

    const succeededTokens = [];
    const failedTokensArr = [];

    // 並列実行（APIレートリミットを考慮して必要であれば for...of での直列実行に変えてください）
    const authPromises = tokens.map(async (token) => {
        try {
            await oauth2(token);
            succeededTokens.push(token);
            appendLog(`✅ 成功: ${token.slice(0, 10)}*****`);
        } catch (error) {
            failedTokensArr.push(token);
            appendLog(`❌ 失敗: ${token.slice(0, 10)}***** → ${error.message}`);
        }
    });

    await Promise.all(authPromises);

    // 結果の反映
    successArea.value = succeededTokens.join('\n');
    failedArea.value = failedTokensArr.join('\n');

    appendLog('🎉 全処理が完了しました');
    startBtn.disabled = false;
    startBtn.textContent = 'Authorize開始';
    startBtn.classList.remove('loading');
});