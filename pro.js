/* English Puzzle — PRO purchase bridge (StoreKit 2 on iOS).
 *
 *   store        the native StoreKit plugin answered; its answer is the truth
 *   unavailable  a native build without the plugin: PRO stays closed
 *   preview      the web build (design/review): a local unlock, never a charge
 *
 * The last StoreKit answer is cached in the save file so an offline launch
 * keeps the unlock; a later "not entitled" answer from Apple clears it.
 */
const MojiPro = (() => {
  'use strict';

  const PRODUCT_ID = 'jp.signlink.MojiRitori.pro';
  const PLUGIN_NAME = 'StoreKit';
  const KEY_PRO = 'mr.pro.v1';

  const state = {
    mode: 'preview',
    owned: false,
    price: '¥300',
    status: 'idle',
    busy: false,
    note: '',
    source: 'fallback',
  };

  function capacitor() {
    return typeof window !== 'undefined' ? window.Capacitor || null : null;
  }
  function plugin() {
    const cap = capacitor();
    const store = cap && cap.Plugins && cap.Plugins[PLUGIN_NAME];
    return store && typeof store.purchase === 'function' ? store : null;
  }
  function nativePlatform() {
    const cap = capacitor();
    if (!cap) return false;
    if (typeof cap.isNativePlatform === 'function') return Boolean(cap.isNativePlatform());
    return typeof cap.platform === 'string' && cap.platform !== 'web';
  }

  function save(owned) {
    try {
      const prev = JSON.parse(localStorage.getItem(KEY_PRO) || '{}');
      localStorage.setItem(KEY_PRO, JSON.stringify(Object.assign({}, prev, { owned: Boolean(owned), checked: Date.now() })));
    } catch (e) { /* private mode */ }
  }

  function cachedOwned() {
    try {
      const v = JSON.parse(localStorage.getItem(KEY_PRO) || '{}');
      return Boolean(v && v.owned);
    } catch (e) { return false; }
  }

  function apply(owned) {
    state.owned = Boolean(owned);
    if (typeof window !== 'undefined' && window.__MR_PRO_CHANGED__) window.__MR_PRO_CHANGED__(state.owned);
  }

  async function refresh() {
    state.mode = plugin() ? 'store' : nativePlatform() ? 'unavailable' : 'preview';
    if (state.mode === 'preview') {
      state.owned = cachedOwned();
      state.note = 'preview';
      return state;
    }
    if (state.mode === 'unavailable') {
      state.owned = cachedOwned();
      state.note = 'unavailable';
      return state;
    }
    try {
      const products = await plugin().getProducts({ ids: [PRODUCT_ID] });
      const first = products && products.products && products.products[0];
      if (first && first.displayPrice) {
        state.price = first.displayPrice;
        state.source = 'store';
      }
      const ent = await plugin().entitlement({ id: PRODUCT_ID });
      apply(ent && ent.entitled);
      save(state.owned);
      state.note = state.owned ? 'owned' : 'idle';
    } catch (e) {
      state.note = 'error';
    }
    return state;
  }

  async function buy() {
    if (state.owned) return 'owned';
    if (state.busy) return 'busy';
    if (state.mode === 'preview') {
      // Design and review builds unlock locally; a native build never does.
      apply(true); save(true); state.note = 'owned';
      return 'success';
    }
    if (!plugin()) { state.note = 'unavailable'; return 'unavailable'; }
    state.busy = true;
    state.status = 'purchasing';
    try {
      const r = await plugin().purchase({ id: PRODUCT_ID });
      const status = r && r.status;
      if (status === 'success' && r.entitled) {
        apply(true); save(true); state.note = 'owned'; return 'success';
      }
      if (status === 'pending') { state.note = 'pending'; return 'pending'; }
      if (status === 'cancelled') { state.note = 'cancelled'; return 'cancelled'; }
      state.note = 'failed';
      return 'failed';
    } catch (e) {
      state.note = 'failed';
      return 'failed';
    } finally {
      state.busy = false;
      state.status = 'idle';
    }
  }

  async function restore() {
    if (!plugin()) {
      if (state.mode === 'preview') { apply(cachedOwned()); return state.owned ? 'owned' : 'none'; }
      state.note = 'unavailable';
      return 'unavailable';
    }
    try {
      const r = await plugin().restore({ id: PRODUCT_ID });
      apply(r && r.entitled);
      save(state.owned);
      state.note = state.owned ? 'owned' : 'none';
      return state.owned ? 'owned' : 'none';
    } catch (e) {
      state.note = 'failed';
      return 'failed';
    }
  }

  function priceLabel() {
    return state.price || '¥300';
  }

  function message() {
    const key = {
      owned: 'pro.thanks',
      pending: 'pro.pending',
      failed: 'pro.failed',
      unavailable: 'pro.unavailable',
    }[state.note];
    if (!key) return '';
    const lang = (window.__MR__ && window.__MR__.settings && window.__MR__.settings().uiLang) || 'ja';
    return (window.MR_I18N ? MR_I18N.t(lang, key) : '');
  }

  return {
    PRODUCT_ID,
    refresh,
    buy,
    restore,
    priceLabel,
    message,
    state: () => Object.assign({}, state),
    owned: () => state.owned,
  };
})();

if (typeof window !== 'undefined') window.MojiPro = MojiPro;
