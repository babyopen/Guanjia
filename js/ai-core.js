/**
 * ai-core.js — 离线自然语言解析、本地 AI 检索与云端 LLM 接口
 * --------------------------------------------------
 * 从 js/store.js 拆分出来，需在 js/printer.js 之后、js/store.js 之前加载
 * （sanitizeState 依赖 sanitizeAiSettings，store 初始化依赖 loadAiMessages）。
 */

function sanitizeAiSettings(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const provider = src.provider === 'openai' ? 'openai' : 'gemini';
  const replyMode = src.replyMode === 'local' || src.replyMode === 'cloud' ? src.replyMode : 'auto';
  const defaultUrl = provider === 'openai'
    ? 'https://api.openai.com/v1/chat/completions'
    : 'https://generativelanguage.googleapis.com/v1beta/models';
  const defaultModel = provider === 'openai' ? 'gpt-4o-mini' : 'gemini-2.5-flash';
  return {
    enabled: Boolean(src.enabled),
    replyMode,
    provider,
    apiUrl: sanitizePrinterApiUrl(src.apiUrl, defaultUrl),
    apiKey: String(src.apiKey || '').trim(),
    model: String(src.model || '').trim() || defaultModel
  };
}

function getAiSettings() {
  return sanitizeAiSettings(state.settings && state.settings.ai);
}

function loadAiMessages() {
  try {
    const raw = localStorage.getItem(AI_CHAT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(m => m && (m.role === 'user' || m.role === 'ai') && typeof m.text === 'string')
      .slice(-40);
  } catch (e) {
    return [];
  }
}

function saveAiMessages() {
  try {
    localStorage.setItem(AI_CHAT_STORAGE_KEY, JSON.stringify(aiMessages.slice(-40)));
  } catch (e) {
    console.warn('[teaspace] 保存 AI 对话失败:', e);
  }
}

function parseChineseNum(raw) {
  const s = String(raw || '').trim();
  if (!s) return null;
  const n = Number(s);
  if (Number.isFinite(n)) return n;
  const map = { '零': 0, '一': 1, '两': 2, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6, '七': 7, '八': 8, '九': 9, '十': 10, '半': 0.5 };
  if (s in map) return map[s];
  if (s === '十二') return 12;
  if (s.startsWith('十') && s.length === 2 && map[s[1]] != null) return 10 + map[s[1]];
  return null;
}

function parseNaturalExpiryDraft(q) {
  const trigger = /(开封|新增效期|记录效期|贴标|到期|过期|打烊|保质)/.test(q);
  const isQuery = /(哪些|什么|查|看看|有没有|多少|怎么|\?|？)/.test(q);
  if (!trigger || isQuery) return null;

  let expiryMode = 'duration';
  let shelfLifeValue = 24;
  let shelfLifeUnit = 'hour';

  if (/当天打烊|今晚打烊|打烊/.test(q)) {
    expiryMode = 'closing';
    shelfLifeValue = null;
    shelfLifeUnit = null;
  } else if (/后天/.test(q)) {
    shelfLifeValue = 2;
    shelfLifeUnit = 'day';
  } else if (/明天/.test(q)) {
    shelfLifeValue = 1;
    shelfLifeUnit = 'day';
  } else {
    const durMatch = q.match(/([0-9]+(?:\.[0-9]+)?|[一二两三四五六七八九十]+)\s*(分钟|分|小时|天)/);
    if (durMatch) {
      const val = Math.max(1, Math.round(parseChineseNum(durMatch[1]) || 1));
      const u = durMatch[2];
      shelfLifeValue = val;
      shelfLifeUnit = u.startsWith('分') ? 'minute' : (u === '小时' ? 'hour' : 'day');
    } else if (!/开封/.test(q)) {
      return null;
    }
  }

  let storage = '冷藏';
  if (/冷冻/.test(q)) storage = '冷冻';
  else if (/常温保温|保温/.test(q)) storage = '常温保温';
  else if (/常温/.test(q)) storage = '常温';
  else if (/阴凉|干燥/.test(q)) storage = '阴凉干燥';

  let name = q
    .replace(/^(帮我|请)?\s*(记录|新增|添加|记一下)?\s*(效期|开封了?|开了一?[盒瓶袋桶罐包个份]?|贴标)?\s*/g, '')
    .replace(/([0-9]+(?:\.[0-9]+)?|[一二两三四五六七八九十]+)\s*(分钟|分|小时|天)(后|内)?(过期|到期)?/g, '')
    .replace(/(当天打烊|今晚打烊|打烊|后天|明天)(过期|到期)?/g, '')
    .replace(/(冷冻|常温保温|保温|常温|阴凉干燥|冷藏)/g, '')
    .replace(/[，,。；;：:]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!name || name.length < 2) return null;
  const computed = computeExpiryFromShelfLife(expiryMode, shelfLifeValue, shelfLifeUnit);
  return {
    type: 'expiryDraft',
    name,
    storage,
    expiryMode: computed.expiryMode,
    shelfLifeValue: computed.shelfLifeValue,
    shelfLifeUnit: computed.shelfLifeUnit,
    expiryDate: computed.expiryDate,
    displayExpiry: computed.display,
    note: 'AI 快捷录入',
    done: false
  };
}

function parseNaturalStockDraft(q) {
  const isQuery = /(哪些|什么|查|看看|有没有|多少|需要补|\?|？)/.test(q);
  if (isQuery) return null;

  const hitItem = state.inventory.find(i => q.toLowerCase().includes(String(i.name || '').toLowerCase()));
  if (!hitItem) return null;

  const mSet = q.match(/(?:剩|还有|改成|设为|盘点为?|更新为?)\s*([0-9]+(?:\.[0-9]+)?|[一二两三四五六七八九十半]+)/);
  const mSub = q.match(/(?:少了?|用了?|消耗了?|减了?|减少|-)\s*([0-9]+(?:\.[0-9]+)?|[一二两三四五六七八九十半]+)/);
  const mAdd = q.match(/(?:加了?|多了?|补了?|进了?|进货|入库|增加|\+)\s*([0-9]+(?:\.[0-9]+)?|[一二两三四五六七八九十半]+)/);

  let nextQty = null;
  let opLabel = '';
  if (mSub) {
    const val = parseChineseNum(mSub[1]);
    if (val != null) {
      nextQty = Math.max(0, Math.round((Number(hitItem.qty) - val) * 100) / 100);
      opLabel = `减少 ${val}${hitItem.unit}`;
    }
  } else if (mAdd) {
    const val = parseChineseNum(mAdd[1]);
    if (val != null) {
      nextQty = Math.max(0, Math.round((Number(hitItem.qty) + val) * 100) / 100);
      opLabel = `入库 +${val}${hitItem.unit}`;
    }
  } else if (mSet) {
    const val = parseChineseNum(mSet[1]);
    if (val != null) {
      nextQty = Math.max(0, Math.round(val * 100) / 100);
      opLabel = `设为 ${val}${hitItem.unit}`;
    }
  }
  if (nextQty === null) return null;
  return {
    type: 'stockDraft',
    itemId: hitItem.id,
    name: hitItem.name,
    unit: hitItem.unit,
    prevQty: Number(hitItem.qty),
    nextQty,
    opLabel,
    done: false
  };
}

function scoreMatch(q, target) {
  const lowQ = String(q || '').toLowerCase().trim();
  const lowT = String(target || '').toLowerCase().trim();
  if (!lowQ || !lowT) return 0;
  if (lowT === lowQ) return 100;
  if (lowT.includes(lowQ)) return 75;
  if (lowQ.includes(lowT) && lowT.length >= 2) return 65;
  // 双字切分模糊匹配
  let score = 0;
  const cleaned = lowQ.replace(/(怎么做|怎么|配方|配比|制作|步骤|做法|的|了|吗|呢|一下|查|看看|帮我|请问|[?？!！。，,、；;]+|\s+)/g, '');
  if (cleaned.length >= 2 && lowT.includes(cleaned)) return 60;
  for (let i = 0; i < cleaned.length - 1; i++) {
    const bg = cleaned.slice(i, i + 2);
    if (lowT.includes(bg)) score += 12;
  }
  return score;
}

function buildLocalAiResult(rawQuestion) {
  const q = String(rawQuestion || '').trim();
  const low = q.toLowerCase();
  const cards = [];
  const textParts = [];

  if (!q) {
    return {
      text: '你想查哪款配方、补货原料、临期批次还是备料？也可以直接说“开封一盒鲜牛奶，明天过期”快速录入。',
      cards: [],
      source: 'local',
      matched: true
    };
  }

  // A. 自然语言动作识别（优先于普通查询）
  const expiryDraft = parseNaturalExpiryDraft(q);
  if (expiryDraft) {
    return {
      text: `已为你解析效期记录，确认无误后点击下方按钮即可写入：`,
      cards: [expiryDraft],
      source: 'local',
      matched: true
    };
  }

  const stockDraft = parseNaturalStockDraft(q);
  if (stockDraft) {
    return {
      text: `已识别库存调整，确认后立即更新仓库：`,
      cards: [stockDraft],
      source: 'local',
      matched: true
    };
  }

  const recipeDrafts = parseNaturalRecipeDrafts(q);
  if (recipeDrafts.length > 0) {
    const outCards = [];
    const newNames = [];
    const existingNames = [];
    recipeDrafts.forEach(draft => {
      const draftName = String(draft.name || '').trim().toLowerCase();
      const existing = draftName
        ? state.recipes.find(r => String(r.name || '').trim().toLowerCase() === draftName)
        : null;
      if (existing) {
        const variants = getRecipeVariants(existing);
        const hitVar = variants.find(v => v.size === draft.activeSize);
        const chosenSize = hitVar ? hitVar.size : getActiveVariant(existing).size;
        aiLastRecipeId = existing.id;
        existingNames.push(existing.name);
        outCards.push({ type: 'recipe', recipeId: existing.id, size: chosenSize });
      } else {
        newNames.push(draft.name);
        outCards.push(draft);
      }
    });
    if (recipeDrafts.length === 1) {
      if (existingNames.length > 0) {
        return {
          text: `配方库中已存在【${existingNames[0]}】，为你展示当前配方（如需另存请修改名称）：`,
          cards: outCards,
          source: 'local',
          matched: true
        };
      }
      return {
        text: `配方库暂未收录「${newNames[0]}」，核对无误后点下方按钮即可加入配方库：`,
        cards: outCards,
        source: 'local',
        matched: true
      };
    }
    const parts = [`已识别 ${recipeDrafts.length} 款配方`];
    if (newNames.length > 0) parts.push(`可新增 ${newNames.length} 款（点下方按钮逐条入库）`);
    if (existingNames.length > 0) parts.push(`库内已有 ${existingNames.length} 款（${existingNames.join('、')}）`);
    return {
      text: `${parts.join('，')}：`,
      cards: outCards,
      source: 'local',
      matched: true
    };
  }

  // B. 追问上一款配方的杯型（如 "大杯呢？" / "霸王杯"）
  const sizeAskMatch = q.match(/^(换成|看下?|查一下?|那)?\s*(中杯|大杯|霸王杯|[\u4e00-\u9fa5A-Za-z0-9.]+杯)\s*(呢|吗|怎么做|配比|配方)?[?？]?$/);
  if (sizeAskMatch && aiLastRecipeId) {
    const prevRecipe = state.recipes.find(r => r.id === aiLastRecipeId);
    if (prevRecipe) {
      const wantSize = sizeAskMatch[2];
      const variants = getRecipeVariants(prevRecipe);
      const hitVar = variants.find(v => v.size === wantSize || v.size.includes(wantSize));
      if (hitVar) {
        selectedSizes[prevRecipe.id] = hitVar.size;
        return {
          text: `已切换到【${prevRecipe.name}】${hitVar.size}：`,
          cards: [{ type: 'recipe', recipeId: prevRecipe.id, size: hitVar.size }],
          source: 'local',
          matched: true
        };
      }
      return {
        text: `【${prevRecipe.name}】目前只有这些规格：${variants.map(v => v.size).join('、')}，没有「${wantSize}」。`,
        cards: [{ type: 'recipe', recipeId: prevRecipe.id, size: getActiveVariant(prevRecipe).size }],
        source: 'local',
        matched: true
      };
    }
  }

  // C. 多意图组合查询（效期 + 缺货 + 收藏 + 打印 + 总览）
  if (/(效期|过期|临期|到期|保质|快坏)/.test(low)) {
    const warnMins = getWarnMinutes();
    const warnLabel = formatWarnThreshold(warnMins);
    const expired = [];
    const soon = [];
    state.batches.forEach(b => {
      const info = getExpiryInfo(b, warnMins);
      if (info.status === 'expired') expired.push(b.id);
      else if (info.status === 'soon') soon.push(b.id);
    });
    if (expired.length === 0 && soon.length === 0) {
      textParts.push(`效期状态良好：共 ${state.batches.length} 条记录，暂无已过期或临期（≤${warnLabel}）原料。`);
    } else {
      const summary = [];
      if (expired.length > 0) summary.push(`已过期 ${expired.length} 项`);
      if (soon.length > 0) summary.push(`临期 ${soon.length} 项`);
      textParts.push(`效期预警：${summary.join('，')}（阈值 ≤${warnLabel}）。`);
      cards.push({ type: 'expiry', expiredIds: expired, soonIds: soon });
    }
  }

  if (/(缺货|补货|库存|仓库|进货|不够|买什么|采买|采购)/.test(low)) {
    const lowItems = state.inventory.filter(i => Number(i.qty) <= Number(i.minQty));
    if (lowItems.length === 0) {
      textParts.push(`仓库状态充足：共 ${state.inventory.length} 种原料均高于警戒值，暂时无需补货。`);
    } else {
      textParts.push(`共有 ${lowItems.length} 项原料偏低，建议及时补货：`);
      cards.push({ type: 'stock', itemIds: lowItems.map(i => i.id) });
    }
  }

  if (/(收藏|喜欢|常用|星标|红心)/.test(low)) {
    const favs = state.recipes.filter(r => Boolean(r.favorite));
    if (favs.length === 0) {
      textParts.push('你还没有收藏任何配方。在「配方」页点击爱心图标即可收藏。');
    } else {
      textParts.push(`你已收藏 ${favs.length} 款配方：`);
      cards.push({ type: 'recipeList', recipeIds: favs.map(r => r.id), title: '已收藏配方' });
    }
  }

  if (/(打印|飞鹅|贴纸|标签|小票)/.test(low)) {
    const cfg = getPrinterSettings();
    const ready = Boolean(cfg.user && cfg.ukey && cfg.sn);
    textParts.push(ready
      ? `飞鹅标签打印机已配置（SN：${cfg.sn}，${cfg.paperWidth}×${cfg.paperHeight}mm，默认 ${cfg.copies} 份）。在「效期」页点「打印」即可直接出贴。`
      : '飞鹅标签打印机尚未配置。请到「我的 → 打印与设备 → 飞鹅标签打印机」填写 USER、UKEY 与 SN。');
  }

  if (/(统计|概况|汇总|总览|多少)/.test(low)) {
    const favCount = state.recipes.filter(r => Boolean(r.favorite)).length;
    const lowCount = state.inventory.filter(i => Number(i.qty) <= Number(i.minQty)).length;
    const alertCount = state.batches.filter(b => {
      const info = getExpiryInfo(b, getWarnMinutes());
      return info.status === 'expired' || info.status === 'soon';
    }).length;
    textParts.push(`当前门店数据总览：\n• 配方：${state.recipes.length} 款（收藏 ${favCount} 款）\n• 仓库原料：${state.inventory.length} 种（需补货 ${lowCount} 项）\n• 效期批次：${state.batches.length} 条（临期/过期 ${alertCount} 项）\n• 备料：${getSopDocs().length} 项`);
  }

  if (textParts.length > 0 || cards.length > 0) {
    return {
      text: textParts.join('\n\n'),
      cards,
      source: 'local',
      matched: true
    };
  }

  // D. 加权搜索配方（名称包含关键词时返回全部匹配项）
  const cleanedQ = q.replace(/(怎么做|怎么|配方|配比|制作|步骤|做法|有哪些|有没有|帮我|请问|搜索|查一下|看看|一下|查|找|的|了|吗|呢|[?？!！。，,、；;]+|\s+)/g, '');
  const nameKey = (cleanedQ || q).toLowerCase();

  const exactMatch = state.recipes.find(r => {
    const rn = String(r.name || '').toLowerCase().trim();
    return rn === low || (nameKey && rn === nameKey);
  });
  if (exactMatch) {
    const variants = getRecipeVariants(exactMatch);
    const mentionedVar = variants.find(v => q.includes(v.size));
    const chosenSize = mentionedVar ? mentionedVar.size : getActiveVariant(exactMatch).size;
    aiLastRecipeId = exactMatch.id;
    return {
      text: `找到配方【${exactMatch.name}】· ${exactMatch.category}（你可以继续问“大杯呢？”切换规格）：`,
      cards: [{ type: 'recipe', recipeId: exactMatch.id, size: chosenSize }],
      source: 'local',
      matched: true
    };
  }

  const nameMatches = nameKey
    ? state.recipes.filter(r => String(r.name || '').toLowerCase().includes(nameKey))
    : [];
  if (nameMatches.length === 1) {
    const single = nameMatches[0];
    const variants = getRecipeVariants(single);
    const mentionedVar = variants.find(v => q.includes(v.size));
    const chosenSize = mentionedVar ? mentionedVar.size : getActiveVariant(single).size;
    aiLastRecipeId = single.id;
    return {
      text: `找到配方【${single.name}】· ${single.category}（你可以继续问“大杯呢？”切换规格）：`,
      cards: [{ type: 'recipe', recipeId: single.id, size: chosenSize }],
      source: 'local',
      matched: true
    };
  }
  if (nameMatches.length > 1) {
    const label = cleanedQ || q;
    return {
      text: `找到 ${nameMatches.length} 款名称包含「${label}」的配方，点卡片可展开或切换杯型：`,
      cards: [{ type: 'recipeList', recipeIds: nameMatches.map(r => r.id), title: `匹配配方（${nameMatches.length}）` }],
      source: 'local',
      matched: true
    };
  }

  const scoredRecipes = state.recipes.map(r => {
    const vs = getRecipeVariants(r);
    const s = Math.max(
      scoreMatch(q, r.name),
      scoreMatch(q, r.category) * 0.6,
      ...vs.map(v => scoreMatch(q, v.ingredients) * 0.5),
      ...vs.map(v => scoreMatch(q, v.steps) * 0.4)
    );
    return { recipe: r, score: s };
  }).filter(x => x.score >= 24).sort((a, b) => b.score - a.score);

  if (scoredRecipes.length === 1 && scoredRecipes[0].score >= 55) {
    const top = scoredRecipes[0].recipe;
    const variants = getRecipeVariants(top);
    const mentionedVar = variants.find(v => q.includes(v.size));
    const chosenSize = mentionedVar ? mentionedVar.size : getActiveVariant(top).size;
    aiLastRecipeId = top.id;
    return {
      text: `找到配方【${top.name}】· ${top.category}（你可以继续问“大杯呢？”切换规格）：`,
      cards: [{ type: 'recipe', recipeId: top.id, size: chosenSize }],
      source: 'local',
      matched: true
    };
  }

  // E. 加权搜索备料（不再使用容易误匹配的死板关键词兜底）
  const docs = getSopDocs();
  const scoredDocs = docs.map(doc => {
    const vText = Array.isArray(doc.variants)
      ? doc.variants.map(v => `${v.size} ${v.ingredients} ${v.yieldInfo}`).join(' ')
      : '';
    const s = Math.max(
      scoreMatch(q, doc.title),
      scoreMatch(q, doc.category) * 0.7,
      scoreMatch(q, `${doc.summary} ${doc.content} ${doc.tips} ${vText}`) * 0.45
    );
    return { doc, score: s };
  }).filter(x => x.score >= 30).sort((a, b) => b.score - a.score);

  if (scoredDocs.length > 0 && scoredRecipes.length === 0) {
    const hitDoc = scoredDocs[0].doc;
    const meta = [hitDoc.storage, hitDoc.shelfLife ? `保质期：${hitDoc.shelfLife}` : ''].filter(Boolean).join(' · ');
    const parts = [`【备料 · ${hitDoc.category}】${hitDoc.title}`];
    if (meta) parts.push(meta);
    const vList = Array.isArray(hitDoc.variants) ? hitDoc.variants : [];
    if (vList.length > 0) {
      const av = vList.find(v => v.size === selectedPrepSizes[hitDoc.id]) || vList[0];
      parts.push(`\n原料配比（${av.size}）：\n${av.ingredients}`);
      if (av.yieldInfo) parts.push(`\n参考杯量：\n${av.yieldInfo}`);
    }
    if (hitDoc.content) parts.push(`\n${hitDoc.content}`);
    if (hitDoc.tips) parts.push(`\n注意事项：\n${hitDoc.tips}`);
    return {
      text: parts.join('\n'),
      cards: [],
      source: 'local',
      matched: true
    };
  }

  if (scoredRecipes.length > 0) {
    return {
      text: `找到 ${scoredRecipes.length} 款相关配方，点卡片可展开或切换杯型：`,
      cards: [{ type: 'recipeList', recipeIds: scoredRecipes.map(x => x.recipe.id), title: `相关配方（${scoredRecipes.length}）` }],
      source: 'local',
      matched: true
    };
  }

  return {
    text: `离线助手暂未找到与「${q}」直接匹配的数据。\n\n你可以试试：\n• 今天哪些快过期？\n• 哪些原料需要补货？\n• 开封一盒鲜牛奶，明天过期\n• 黑糖珍珠少了 2 袋`,
    cards: [],
    source: 'local',
    matched: false
  };
}

function buildLocalAiReply(rawQuestion) {
  return buildLocalAiResult(rawQuestion).text;
}

function buildStoreContextText() {
  const warnMins = getWarnMinutes();
  const recipesSummary = state.recipes.slice(0, 30).map(r => {
    const v = getActiveVariant(r);
    return `- ${r.name}(${r.category}${r.favorite ? ',收藏' : ''},${v.size}): ${String(v.ingredients || '').replace(/\n/g, ' / ')}`;
  }).join('\n');
  const invSummary = state.inventory.map(i =>
    `- ${i.name}: ${i.qty}${i.unit}（警戒${i.minQty}${i.unit}${Number(i.qty) <= Number(i.minQty) ? ',缺货' : ''}）`
  ).join('\n');
  const batchSummary = state.batches.map(b => {
    const info = getExpiryInfo(b, warnMins);
    return `- ${b.name}(${b.storage}): ${info.displayExpiry} [${info.badgeText}]`;
  }).join('\n');
  return `你是「Tea Space / 茶铺管家」奶茶门店助手，请用简洁中文回答。\n\n【配方】\n${recipesSummary || '无'}\n\n【仓库库存】\n${invSummary || '无'}\n\n【效期批次】\n${batchSummary || '无'}`;
}

function askCloudLlm(question, aiCfg) {
  const cfg = sanitizeAiSettings(aiCfg || getAiSettings());
  if (!cfg.enabled || !cfg.apiKey) {
    return Promise.resolve({ ok: false, msg: '未启用或未填写 API Key' });
  }
  const sysPrompt = buildStoreContextText();
  if (cfg.provider === 'gemini') {
    const baseUrl = cfg.apiUrl.replace(/\/$/, '');
    const url = `${baseUrl}/${encodeURIComponent(cfg.model)}:generateContent`;
    return fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': cfg.apiKey
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: sysPrompt }] },
        contents: [{ role: 'user', parts: [{ text: question }] }]
      })
    }).then(async res => {
      const json = await res.json();
      const text = json && json.candidates && json.candidates[0] && json.candidates[0].content && json.candidates[0].content.parts
        ? json.candidates[0].content.parts.map(p => p.text || '').join('')
        : '';
      if (res.ok && text) return { ok: true, text: text.trim() };
      return { ok: false, msg: (json && json.error && json.error.message) || `HTTP ${res.status}` };
    }).catch(err => ({ ok: false, msg: err && err.message ? err.message : '网络请求失败' }));
  }

  return fetch(cfg.apiUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cfg.apiKey}`
    },
    body: JSON.stringify({
      model: cfg.model,
      messages: [
        { role: 'system', content: sysPrompt },
        { role: 'user', content: question }
      ],
      temperature: 0.4
    })
  }).then(async res => {
    const json = await res.json();
    const text = json && json.choices && json.choices[0] && json.choices[0].message && json.choices[0].message.content;
    if (res.ok && text) return { ok: true, text: String(text).trim() };
    return { ok: false, msg: (json && json.error && json.error.message) || `HTTP ${res.status}` };
  }).catch(err => ({ ok: false, msg: err && err.message ? err.message : '网络请求失败' }));
}


function splitGluedTitleLine(line) {
  const s = String(line || '').trim();
  if (!s || !/[：:]/.test(s)) return null;
  // 匹配结尾形如 " 标题（括号说明）"、" 标题 ｜ 中杯" 或 " 短标题" 的黏连新配方名
  const patterns = [
    /^(.+[：:].*?)\s+([^\s：:→。；;（(]{2,24}[（(][^）)]+[）)])\s*$/,
    /^(.+[：:].*?)\s+([^\s：:→。；;｜|]{2,20}\s*[｜|]\s*[^\s：:→。；;]{1,10})\s*$/,
    /^(.+[：:].*?)\s+([^\s：:→。；;]{2,20})\s*$/
  ];
  for (let i = 0; i < patterns.length; i++) {
    const m = s.match(patterns[i]);
    if (m && m[1].trim() && m[2].trim()) {
      return [m[1].trim(), m[2].trim()];
    }
  }
  return null;
}

function normalizeSingleLineRecipeText(raw) {
  let text = String(raw || '').replace(/\r\n/g, '\n').trim();
  const existingLines = text.split('\n').map(l => l.trim()).filter(Boolean);
  if (existingLines.length >= 3) return text;
  const hasCue = /(原料配比|原料|配料|配比|用料|食材|制作步骤|步骤|做法)/.test(text);
  const hasColon = /[：:]/.test(text);
  if (!hasCue || !hasColon) return text;
  text = text
    .replace(/\s+(原料配比|制作步骤|原料|配料|配比|用料|食材|步骤|做法)([：:]?)\s+/g, '\n$1$2\n')
    .replace(/\s+([^\s：:]{1,12}[：:])/g, '\n$1');
  return text;
}

function parseNaturalRecipeDrafts(raw) {
  const text = normalizeSingleLineRecipeText(raw);
  const rawLines = text.split('\n').map(l => l.trim()).filter(Boolean);
  if (rawLines.length < 3) return [];

  const headerRe = /^(原料|配料|配比|原料配比|用料|食材)[：:]?$/;
  // 若某行是“上一条配方的步骤 下一条配方的名称”黏连在一起，且紧跟“原料配比”，则拆成两行
  const lines = [];
  for (let i = 0; i < rawLines.length; i++) {
    const cur = rawLines[i];
    const next = i + 1 < rawLines.length ? rawLines[i + 1] : '';
    if (next && headerRe.test(next) && /[：:]/.test(cur)) {
      const split = splitGluedTitleLine(cur);
      if (split) {
        lines.push(split[0], split[1]);
        continue;
      }
    }
    lines.push(cur);
  }

  const starts = [];
  for (let i = 1; i < lines.length; i++) {
    if (!headerRe.test(lines[i])) continue;
    const prev = lines[i - 1];
    if (!/^\d+[.、)）]/.test(prev) && prev.length <= 36 && !/[：:]/.test(prev)) {
      starts.push(i - 1);
    }
  }
  if (starts.length >= 2) {
    const drafts = [];
    for (let i = 0; i < starts.length; i++) {
      const end = i + 1 < starts.length ? starts[i + 1] : lines.length;
      const draft = parseNaturalRecipeDraft(lines.slice(starts[i], end).join('\n'));
      if (draft) drafts.push(draft);
    }
    if (drafts.length > 0) return drafts;
  }
  const single = parseNaturalRecipeDraft(lines.join('\n'));
  return single ? [single] : [];
}

function parseNaturalRecipeDraft(raw) {
  const text = normalizeSingleLineRecipeText(raw);
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
  if (lines.length < 3) return null;

  const hasRecipeCue = /(原料|配料|配比|食材|用料|步骤|做法|制作)/.test(text);
  const hasUnits = /(ml|ML|g|G|克|毫升|勺|颗|片|滴|份|泵)/.test(text);
  if (!hasRecipeCue && !(lines.length >= 4 && hasUnits)) return null;

  // 第一行作为饮品名称（去除常见前缀、书名号及杯型分隔符如｜中杯）
  let detectedSize = null;
  const firstLineRaw = lines[0]
    .replace(/^(配方名称|饮品名称|配方|饮品|菜谱|新增配方|导入配方|名称|品名)[：:\s]*/g, '')
    .replace(/[【】《》「」]/g, '')
    .trim();
  const sizeHintMatch = firstLineRaw.match(/(中杯|大杯|超大杯|霸王杯|标准杯|常规杯|热饮|冰饮)/);
  if (sizeHintMatch) detectedSize = sizeHintMatch[1];
  let name = firstLineRaw
    .replace(/(中杯|大杯|超大杯|霸王杯|标准杯|常规杯)/g, '')
    .replace(/^[\s｜|·\-—/:：]+|[\s｜|·\-—/:：]+$/g, '')
    .trim();
  if (name.startsWith('(') && name.endsWith(')')) name = name.slice(1, -1).trim();
  if (name.startsWith('（') && name.endsWith('）')) name = name.slice(1, -1).trim();
  if (!name || name.length > 32 || /^(原料|配料|配比|步骤|做法)/.test(name)) {
    name = '未命名配方';
  }

  // 匹配现有分类（未命中时标记为待自选）
  const cats = getRecipeCategories();
  let category = '';
  let categoryMatched = false;
  const hitCat = cats.find(c => text.includes(c));
  if (hitCat) {
    category = hitCat;
    categoryMatched = true;
  }

  // 匹配杯型
  let size = detectedSize || '中杯';
  if (!detectedSize) {
    if (/霸王杯|1000ml/i.test(text)) size = '霸王杯';
    else if (/大杯|700ml/i.test(text)) size = '大杯';
  }

  const ingLines = [];
  const stepLines = [];
  let section = 'ing';

  for (let i = 1; i < lines.length; i++) {
    const ln = lines[i];
    if (/^(分类|类别)[：:]/.test(ln)) {
      const cVal = ln.replace(/^(分类|类别)[：:]\s*/, '').trim();
      if (cVal) {
        category = cVal;
        categoryMatched = true;
      }
      continue;
    }
    if (/^(杯型|规格)[：:]/.test(ln)) {
      const sVal = ln.replace(/^(杯型|规格)[：:]\s*/, '').trim();
      if (sVal) size = sVal;
      continue;
    }
    if (/^(原料|配料|配比|原料配比|用料|食材)[：:]?$/.test(ln)) {
      section = 'ing';
      continue;
    }
    if (/^(步骤|制作步骤|做法|制作|操作)[：:]?$/.test(ln)) {
      section = 'step';
      continue;
    }
    if (/^\d+[.、)）]/.test(ln)) {
      section = 'step';
    }
    if (section === 'step') stepLines.push(ln);
    else ingLines.push(ln);
  }

  if (ingLines.length === 0 && stepLines.length === 0) return null;

  return {
    type: 'recipeDraft',
    name,
    category: categoryMatched ? category : '',
    categoryNeedsPick: !categoryMatched,
    activeSize: size,
    variants: [{
      size,
      ingredients: ingLines.join('\n'),
      steps: stepLines.join('\n')
    }],
    done: false
  };
}

function extractRecipesFromJsonText(rawText) {
  let clean = String(rawText || '').trim();
  clean = clean.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  const startObj = clean.indexOf('{');
  const endObj = clean.lastIndexOf('}');
  if (startObj === -1 || endObj === -1 || endObj <= startObj) return [];
  try {
    const parsed = JSON.parse(clean.slice(startObj, endObj + 1));
    const list = Array.isArray(parsed && parsed.recipes) ? parsed.recipes : (parsed && parsed.name ? [parsed] : []);
    const cats = getRecipeCategories();
    return list
      .filter(r => r && typeof r === 'object' && String(r.name || '').trim())
      .map(r => {
        const rawVars = Array.isArray(r.variants) && r.variants.length > 0
          ? r.variants
          : [{ size: r.size || '中杯', ingredients: r.ingredients || '', steps: r.steps || '' }];
        const variants = rawVars
          .filter(v => v && typeof v === 'object')
          .map(v => ({
            size: cleanCupSizeLabel(v.size || '中杯') || '中杯',
            ingredients: String(v.ingredients || '').trim(),
            steps: String(v.steps || '').trim()
          }));
        if (variants.length === 0) {
          variants.push({ size: '中杯', ingredients: '', steps: '' });
        }
        const rawCat = String(r.category || '').trim();
        const category = rawCat && cats.includes(rawCat) ? rawCat : (rawCat || cats[0] || '奶茶系列');
        return {
          type: 'recipeDraft',
          name: String(r.name).trim(),
          category,
          activeSize: variants[0].size,
          variants,
          done: false
        };
      });
  } catch (e) {
    return [];
  }
}

function extractRecipesWithCloudLlm(userPrompt, attachment, aiCfg) {
  const cfg = sanitizeAiSettings(aiCfg || getAiSettings());
  if (!cfg.enabled || !cfg.apiKey) {
    return Promise.resolve({ ok: false, msg: '未启用云端模型或未填写 API Key' });
  }
  const cats = getRecipeCategories().join('、');
  const sysPrompt = `你是奶茶门店配方结构化提取助手。请从用户提供的文字、图片或文档中提取所有饮品配方，并严格只返回合法 JSON，不要包含解释文字或多余代码块。
输出格式：
{"recipes":[{"name":"饮品名","category":"从[${cats}]中选择最合适的分类","variants":[{"size":"中杯","ingredients":"每行一项原料与用量","steps":"制作步骤"}]}]}`;

  const textPart = userPrompt || '请提取附件中的全部饮品配方并按 JSON 格式输出。';

  if (cfg.provider === 'gemini') {
    const baseUrl = cfg.apiUrl.replace(/\/$/, '');
    const url = `${baseUrl}/${encodeURIComponent(cfg.model)}:generateContent`;
    const parts = [{ text: textPart }];
    if (attachment && attachment.base64 && attachment.mimeType) {
      parts.push({
        inlineData: {
          mimeType: attachment.mimeType,
          data: attachment.base64
        }
      });
    } else if (attachment && attachment.textContent) {
      parts.push({ text: `【文档：${attachment.name || '附件'}】\n${attachment.textContent}` });
    }
    return fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': cfg.apiKey
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: sysPrompt }] },
        contents: [{ role: 'user', parts }],
        generationConfig: { responseMimeType: 'application/json' }
      })
    }).then(async res => {
      const json = await res.json();
      const rawText = json && json.candidates && json.candidates[0] && json.candidates[0].content && json.candidates[0].content.parts
        ? json.candidates[0].content.parts.map(p => p.text || '').join('')
        : '';
      if (!res.ok || !rawText) {
        return { ok: false, msg: (json && json.error && json.error.message) || `HTTP ${res.status}` };
      }
      const cards = extractRecipesFromJsonText(rawText);
      if (cards.length > 0) return { ok: true, cards };
      return { ok: false, msg: '模型返回内容未能解析为配方结构', raw: rawText };
    }).catch(err => ({ ok: false, msg: err && err.message ? err.message : '网络请求失败' }));
  }

  // OpenAI compatible
  const content = [{ type: 'text', text: attachment && attachment.textContent ? `${textPart}\n\n【文档：${attachment.name || '附件'}】\n${attachment.textContent}` : textPart }];
  if (attachment && attachment.dataUrl && attachment.isImage) {
    content.push({ type: 'image_url', image_url: { url: attachment.dataUrl } });
  }
  return fetch(cfg.apiUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cfg.apiKey}`
    },
    body: JSON.stringify({
      model: cfg.model,
      messages: [
        { role: 'system', content: sysPrompt },
        { role: 'user', content }
      ],
      temperature: 0.2
    })
  }).then(async res => {
    const json = await res.json();
    const rawText = json && json.choices && json.choices[0] && json.choices[0].message && json.choices[0].message.content;
    if (!res.ok || !rawText) {
      return { ok: false, msg: (json && json.error && json.error.message) || `HTTP ${res.status}` };
    }
    const cards = extractRecipesFromJsonText(rawText);
    if (cards.length > 0) return { ok: true, cards };
    return { ok: false, msg: '模型返回内容未能解析为配方结构', raw: String(rawText) };
  }).catch(err => ({ ok: false, msg: err && err.message ? err.message : '网络请求失败' }));
}
