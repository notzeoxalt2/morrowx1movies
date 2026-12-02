// --- Morrow: hedged fetch (shared snippet, keep identical across providers) ---
// The app runs ~50 providers at once, so extra connections congest the user's line.
// Only TMDB is hedged: a second attempt goes to api.tmdb.org if the first has not answered
// within 2.5 s; TMDB answers are cached per URL. Any other GET/HEAD is sent once, and retried
// once only when the connection failed outright within 1.5 s (refused/reset, not a timeout).
// Media, segment and link-check requests are never duplicated.
var fetch = (function (base) {
  if (typeof base !== "function" || base.__morrowHedged) return base;
  var HEDGE_MS = 2500;
  var TMDB_RE = /^https:\/\/api\.themoviedb\.org\//i;
  var tmdbCache = {};
  function once(url, options) {
    var t0 = Date.now();
    var p;
    try { p = Promise.resolve(base(url, options)); } catch (e) { p = Promise.reject(e); }
    return p.then(function (res) {
      var quickFail = res && !res.status && Date.now() - t0 < 1500 && !/time/i.test(String(res.statusText || ""));
      return quickFail ? Promise.resolve(base(url, options)).catch(function () { return res; }) : res;
    }, function (err) {
      if (Date.now() - t0 < 1500) return base(url, options);
      throw err;
    });
  }
  var hedged = function (url, options) {
    var method = String((options && options.method) || "GET").toUpperCase();
    if ((method !== "GET" && method !== "HEAD") || (options && (options.body || options.noHedge))) return base(url, options);
    var u = String(url);
    if (!(TMDB_RE.test(u) && method === "GET")) return once(url, options);
    var hit = tmdbCache[u];
    if (hit && Date.now() - hit.at < 30 * 60 * 1000) return Promise.resolve(typeof hit.res.clone === "function" ? hit.res.clone() : hit.res);
    options = Object.assign({}, options || {});
    options.timeoutMs = Math.min(Number(options.timeoutMs) || 6000, 6000);
    var alt = u.replace(TMDB_RE, "https://api.tmdb.org/");
    return new Promise(function (resolve, reject) {
      var started = 0, settled = 0, done = false, answer = null, lastErr = null, timer = null;
      function win(res) {
        done = true;
        clearTimeout(timer);
        // Stream-bodied responses can be read once: keep a clone for later readers.
        if (res.status === 200) tmdbCache[u] = { at: Date.now(), res: typeof res.clone === "function" ? res.clone() : res };
        resolve(res);
      }
      function start() {
        if (done || started >= 2) return;
        var target = started === 0 ? url : alt;
        started++;
        var p;
        try { p = Promise.resolve(base(target, options)); } catch (e) { p = Promise.reject(e); }
        p.then(function (res) { finish(res, null); }, function (err) { finish(null, err); });
      }
      function finish(res, err) {
        settled++;
        if (done) return;
        if (res && res.status >= 200 && res.status < 400) { win(res); return; }
        if (res && (!answer || (!answer.status && res.status))) answer = res;
        if (!res) lastErr = err;
        if (started < 2) {
          if (res && res.status) { win(res); return; }
          clearTimeout(timer); start(); return;
        }
        if (settled >= started) { done = true; if (answer) resolve(answer); else reject(lastErr); }
      }
      start();
      timer = setTimeout(start, HEDGE_MS);
    });
  };
  hedged.__morrowHedged = true;
  return hedged;
})(typeof globalThis !== "undefined" ? globalThis.fetch : undefined);
// --- end hedged fetch ---

var _0x2a35f6=_0x2bf8;(function(_0x29e659,_0x2ab58e){var _0x357f73={_0x3ee5b3:0x96,_0x3cb309:0xbd,_0x2aa0ae:0x9d,_0x5c703a:0x88,_0x1eef60:0x9b,_0x3d748c:0x87,_0x166d50:0xa6,_0x2df2be:0x8c},_0x5cb990=_0x2bf8,_0x313054=_0x29e659();while(!![]){try{var _0x3dc1fe=parseInt(_0x5cb990(0xa4))/0x1+-parseInt(_0x5cb990(_0x357f73._0x3ee5b3))/0x2+parseInt(_0x5cb990(_0x357f73._0x3cb309))/0x3+-parseInt(_0x5cb990(_0x357f73._0x2aa0ae))/0x4+parseInt(_0x5cb990(_0x357f73._0x5c703a))/0x5*(-parseInt(_0x5cb990(_0x357f73._0x1eef60))/0x6)+-parseInt(_0x5cb990(_0x357f73._0x3d748c))/0x7+-parseInt(_0x5cb990(_0x357f73._0x166d50))/0x8*(-parseInt(_0x5cb990(_0x357f73._0x2df2be))/0x9);if(_0x3dc1fe===_0x2ab58e)break;else _0x313054['push'](_0x313054['shift']());}catch(_0x2cb502){_0x313054['push'](_0x313054['shift']());}}}(_0x157f,0x418d1));var TMDB_KEY=_0x2a35f6(0xad),DOMAINS_URL='https://raw.githubusercontent.com/wooodyhood/nuvio-repo/main/domains.json',MOVIX_FALLBACK=_0x2a35f6(0x93),_cachedEndpoint=null;function _0x157f(){var _0x19afc0=['Bw92AxG','ovHryLPTrW','nZiWCa','CMvWBgfJzq','Bw92Awu','CMvMzxjLCG','zxbPC29Kzv9YDw5FDgLTzq','rhvHBc1bDwrPBW','y2fZAa','mta4mha','Dw5KzwzPBMvK','otu5mJe0EMDdEMfy','8j+nVYa','l2fWAs9JCgfZBwfSl3r2lW','8j+hUVcFH7GG4OcIipcFH6VWN4E3','r0vu','mtjSCNLnC3C','zMLYC3rFywLYx2rHDgu','mtC0odC2ognSDNzkBa','jMXHBMD1ywDLpwvUlvvt','BMfTzq','Dg9vChbLCKnHC2u','DgHLBG','ywXS','C2XPy2u','mtq5nti2AK1syNje','BgfUzW','nZKYndqZmKnTv1bwuG','mta4ma','Ahr0Chm6lY9TB3zPEc4','ig1PBG','zM9YrwfJAa','zhvYyxrPB24','yxbP','zJnKnZu3odi0zJa4zweYy2zMndvLyJHMndDJytnHmwu','Ahr0Chm6lY9HCgKUDgHLBw92AwvKyI5VCMCVmY8','jMvWAxnVzgu9','8j+hQ/cFH7C','zMLSDgvY','zxHWB3j0CW','tw92AxG','BgvUz3rO','z2v0u3rYzwfTCW','Btn1oa','ic0G','CMvSzwfZzv9KyxrL','CgXHEwvY','ChvZAa','ihWG','Aw5KzxHpzG','mte2ntiYn0nSAu9ksG','ANnVBG','sc4YnJq','BgLUA3m','tw92AxGGFca','EwvHCG','BwfW','Dg9mB3DLCKnHC2u','p2fWAv9RzxK9','C3bSAxq','vK9tvezs','CMvZB2X2zq','y2f0y2G','C291CMnLCW','DgL0Bgu','ihWG8j+oTsa','l3n0CMvHBt9ZzwfZB249','mJmZmtCYmu9dqw9owG','mJuYmJvzs0voAvK','l3n0CMvHBq','DxjS'];_0x157f=function(){return _0x19afc0;};return _0x157f();}function getTmdbMetadata(_0x27aaad,_0x579339){var _0x45457c={_0x1c7d44:0x8f,_0x50f3c4:0x9e},_0x114a35={_0x38a933:0xb8,_0x5c8a8a:0xa9},_0x319e14=_0x2a35f6,_0x22192c=_0x319e14(0xae)+(_0x579339==='tv'?'tv':_0x319e14(_0x45457c._0x1c7d44))+'/'+_0x27aaad+_0x319e14(0x7e)+TMDB_KEY+_0x319e14(_0x45457c._0x50f3c4);return fetch(_0x22192c)['then'](function(_0x276b6d){var _0x4d273b=_0x319e14;return _0x276b6d[_0x4d273b(0xbe)]();})['then'](function(_0x3077cb){var _0x4c713f=_0x319e14,_0x194fba=_0x3077cb[_0x4c713f(_0x114a35._0x38a933)]||_0x3077cb[_0x4c713f(0x9c)]||'';return{'name':_0x3077cb[_0x4c713f(0x84)]||_0x3077cb['name']||_0x4c713f(0xb3),'year':_0x194fba?_0x194fba[_0x4c713f(0x7f)]('-')[0x0]:'','duration':_0x579339===_0x4c713f(0x8f)&&_0x3077cb['runtime']?_0x3077cb['runtime']+'\x20min':_0x579339==='tv'&&_0x3077cb[_0x4c713f(0x91)]&&_0x3077cb['episode_run_time']['length']>0x0?_0x3077cb[_0x4c713f(0x91)][0x0]+_0x4c713f(_0x114a35._0x5c8a8a):''};})['catch'](function(){var _0x4ec38a=_0x319e14;return{'name':_0x4ec38a(0xb3),'year':'','duration':''};});}function getEpisodeInfo(_0x394bd7,_0x8879af,_0x4021d4){var _0x10fe55=_0x2a35f6;if(!_0x394bd7||!_0x8879af||!_0x4021d4)return Promise[_0x10fe55(0x81)](null);var _0x4de06e='https://api.themoviedb.org/3/tv/'+_0x394bd7+'/season/'+_0x8879af+'/episode/'+_0x4021d4+_0x10fe55(0x7e)+TMDB_KEY+_0x10fe55(0x9e);return fetch(_0x4de06e)['then'](function(_0x2ec0b3){return _0x2ec0b3['json']();})['then'](function(_0x3b5101){return{'name':_0x3b5101['name']||null,'duration':_0x3b5101['runtime']?_0x3b5101['runtime']+'\x20min':null};})[_0x10fe55(0x82)](function(){return null;});}function buildTitle(_0x48dfca,_0x31f40c,_0x2fe997,_0x4e3592,_0xbff04c,_0x55b198,_0x5beac5,_0x533cb8,_0x2c55a6){var _0x1a8d32={_0x242689:0x8e,_0x23ed36:0x92,_0xef597:0x99,_0x95a154:0x97,_0x35ffa2:0x9f,_0x464df3:0xbb,_0x2c80ae:0x9f,_0x2a4eda:0xc2,_0x2d40ad:0xbc,_0x3d4541:0xab,_0x7edcb0:0xab,_0x2889ba:0xab},_0x2f90bf=_0x2a35f6,_0x146172=_0x31f40c[_0x2f90bf(0xc4)]()[_0x2f90bf(_0x1a8d32._0x242689)](/p/g,'')+'p',_0x2dd22d='⚡',_0x519a57='VF',_0x23f645=_0x2f90bf(0xb0),_0x4482f7=(String(_0x2fe997)+'\x20'+String(_0x31f40c)+'\x20'+String(_0x55b198))['toUpperCase']();if(_0x4482f7['indexOf']('MULTI')!==-0x1||_0x4482f7['indexOf']('DUAL')!==-0x1)_0x519a57=_0x2f90bf(_0x1a8d32._0x23ed36),_0x23f645=_0x2f90bf(_0x1a8d32._0xef597);else _0x4482f7['indexOf']('VOST')!==-0x1&&(_0x519a57='VOSTFR',_0x23f645=_0x2f90bf(0x99));var _0x3edf99=_0x2f90bf(_0x1a8d32._0x95a154);_0x5beac5&&_0x533cb8?_0x3edf99+='S'+_0x5beac5+'\x20E'+_0x533cb8+(_0x2c55a6&&_0x2c55a6[_0x2f90bf(_0x1a8d32._0x35ffa2)]?_0x2f90bf(0xb7)+_0x2c55a6[_0x2f90bf(0x9f)]:'')+_0x2f90bf(_0x1a8d32._0x464df3)+_0x48dfca[_0x2f90bf(_0x1a8d32._0x2c80ae)]:_0x3edf99+=_0x48dfca[_0x2f90bf(_0x1a8d32._0x2c80ae)]+(_0x48dfca[_0x2f90bf(_0x1a8d32._0x2a4eda)]?'\x20-\x20'+_0x48dfca[_0x2f90bf(_0x1a8d32._0x2a4eda)]:'');var _0x5da3b7=_0x2dd22d+'\x20'+_0x146172+'\x20|\x20💬\x20'+_0x519a57+_0x2f90bf(0x85)+_0x23f645,_0x39586b=(_0x4e3592||'M3U8')['toUpperCase'](),_0x2f4914=_0x2f90bf(0xbf);(_0x4482f7['indexOf']('HEVC')!==-0x1||_0x4482f7[_0x2f90bf(_0x1a8d32._0x2d40ad)]('X265')!==-0x1||_0x4482f7[_0x2f90bf(0xbc)]('H265')!==-0x1)&&(_0x2f4914='H.265');var _0x271807=_0x2c55a6&&_0x2c55a6[_0x2f90bf(_0x1a8d32._0x3d4541)]?_0x2c55a6[_0x2f90bf(_0x1a8d32._0x7edcb0)]:_0x48dfca[_0x2f90bf(_0x1a8d32._0x2889ba)],_0x242352=_0x271807?'\x20|\x20'+_0x271807:'',_0x3fd813='💿\x20'+_0x39586b+'\x20•\x20'+_0x2f4914+'\x20|\x20🎧\x20AAC'+_0x242352;return _0x3edf99+'\x0a'+_0x5da3b7+'\x0a'+_0x3fd813;}function _0x2bf8(_0x2113e7,_0x127d42){_0x2113e7=_0x2113e7-0x7e;var _0x157f10=_0x157f();var _0x2bf831=_0x157f10[_0x2113e7];if(_0x2bf8['YgFTRO']===undefined){var _0x44f4ba=function(_0x43a286){var _0x2a254b='abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789+/=';var _0x27aaad='',_0x579339='';for(var _0x22192c=0x0,_0x276b6d,_0x3077cb,_0x194fba=0x0;_0x3077cb=_0x43a286['charAt'](_0x194fba++);~_0x3077cb&&(_0x276b6d=_0x22192c%0x4?_0x276b6d*0x40+_0x3077cb:_0x3077cb,_0x22192c++%0x4)?_0x27aaad+=String['fromCharCode'](0xff&_0x276b6d>>(-0x2*_0x22192c&0x6)):0x0){_0x3077cb=_0x2a254b['indexOf'](_0x3077cb);}for(var _0x394bd7=0x0,_0x8879af=_0x27aaad['length'];_0x394bd7<_0x8879af;_0x394bd7++){_0x579339+='%'+('00'+_0x27aaad['charCodeAt'](_0x394bd7)['toString'](0x10))['slice'](-0x2);}return decodeURIComponent(_0x579339);};_0x2bf8['OBsBMX']=_0x44f4ba,_0x2bf8['OMzWBM']={},_0x2bf8['YgFTRO']=!![];}var _0x25b185=_0x157f10[0x0],_0xf86ad3=_0x2113e7+_0x25b185,_0x4ef7d2=_0x2bf8['OMzWBM'][_0xf86ad3];return!_0x4ef7d2?(_0x2bf831=_0x2bf8['OBsBMX'](_0x2bf831),_0x2bf8['OMzWBM'][_0xf86ad3]=_0x2bf831):_0x2bf831=_0x4ef7d2,_0x2bf831;}function detectApi(){var _0x1f944c={_0x553cf6:0xa8};if(_cachedEndpoint)return Promise['resolve'](_cachedEndpoint);return fetch(DOMAINS_URL)['then'](function(_0x4bec86){return _0x4bec86['ok']?_0x4bec86['json']():Promise['reject']();})['then'](function(_0x160061){var _0x5bcbee=_0x2bf8,_0x5b2afa=_0x160061[_0x5bcbee(0x8b)]||MOVIX_FALLBACK;return _cachedEndpoint={'api':'https://api.movix.'+_0x5b2afa,'referer':_0x5bcbee(_0x1f944c._0x553cf6)+_0x5b2afa+'/'},_cachedEndpoint;})['catch'](function(){return _cachedEndpoint={'api':'https://api.movix.'+MOVIX_FALLBACK,'referer':'https://movix.'+MOVIX_FALLBACK+'/'},_cachedEndpoint;});}function resolveRedirect(_0x19f047,_0x5d8074){var _0x42cd9a={_0xdf0824:0x9a},_0x2826cb={_0x22079c:0x8a},_0x288299=_0x2a35f6;return fetch(_0x19f047,{'method':_0x288299(_0x42cd9a._0xdf0824),'redirect':'follow','headers':{'User-Agent':'Mozilla/5.0','Referer':_0x5d8074}})['then'](function(_0x777d3d){var _0x255d76=_0x288299;return _0x777d3d[_0x255d76(_0x2826cb._0x22079c)]||_0x19f047;})[_0x288299(0x82)](function(){return _0x19f047;});}function resolveEmbed(_0x16b0f3,_0x4d4d48){var _0xc8944f={_0x5ec6f1:0xa1},_0x1570a7=_0x2a35f6;return fetch(_0x16b0f3,{'method':'GET','redirect':'follow','headers':{'User-Agent':'Mozilla/5.0','Referer':_0x4d4d48}})[_0x1570a7(_0xc8944f._0x5ec6f1)](function(_0x5f5378){return _0x5f5378['text']();})['then'](function(_0x1a4b38){var _0x357168=_0x1570a7,_0x425b97=[/file\s*:\s*["']([^"']+\.m3u8[^"']*)["']/i,/source\s+src=["']([^"']+\.m3u8[^"']*)["']/i,/["']([^"']*\.m3u8(?:\?[^"']*)?)["']/i];for(var _0x29f66c=0x0;_0x29f66c<_0x425b97[_0x357168(0xb4)];_0x29f66c++){var _0x3884f1=_0x1a4b38['match'](_0x425b97[_0x29f66c]);if(_0x3884f1)return _0x3884f1[0x1]['startsWith']('//')?'https:'+_0x3884f1[0x1]:_0x3884f1[0x1];}return null;})[_0x1570a7(0x82)](function(){return null;});}function fetchPurstream(_0x40939b,_0x3e3fa5,_0x248b98,_0x398da9,_0x26a352,_0x55dab8){var _0x4fc634={_0x1ef089:0xaf,_0x5d59f2:0x89},_0x1fbd53=_0x2a35f6,_0xdb4c55=_0x398da9==='tv'?_0x40939b+'/api/purstream/tv/'+_0x248b98+_0x1fbd53(0x86)+(_0x26a352||0x1)+_0x1fbd53(_0x4fc634._0x1ef089)+(_0x55dab8||0x1):_0x40939b+'/api/purstream/movie/'+_0x248b98+_0x1fbd53(_0x4fc634._0x5d59f2);return fetch(_0xdb4c55,{'headers':{'Referer':_0x3e3fa5}})['then'](function(_0x43751f){return _0x43751f['json']();})['then'](function(_0x29bb94){var _0x3df380=_0x1fbd53;return _0x29bb94[_0x3df380(0x83)]||[];});}function fetchCpasmal(_0x5423f9,_0x101f58,_0x44ee3d,_0x307147,_0x4b17da,_0xb7422c){var _0x2d9e61={_0x4b57c9:0x98,_0x11af41:0xa1},_0x322756={_0xcb7dc2:0xc0},_0x2f6652=_0x2a35f6,_0x2688f4=_0x307147==='tv'?_0x5423f9+_0x2f6652(_0x2d9e61._0x4b57c9)+_0x44ee3d+'/'+(_0x4b17da||0x1)+'/'+(_0xb7422c||0x1):_0x5423f9+'/api/cpasmal/movie/'+_0x44ee3d;return fetch(_0x2688f4,{'headers':{'Referer':_0x101f58}})[_0x2f6652(0xa1)](function(_0x2c9d6a){var _0x45931b=_0x2f6652;return _0x2c9d6a[_0x45931b(0xbe)]();})[_0x2f6652(_0x2d9e61._0x11af41)](function(_0x3eac4f){var _0x154f44=_0x2f6652,_0x5f404e=[];return['vf','vostfr'][_0x154f44(0xaa)](function(_0x1185e3){var _0xd1fa5={_0x2f95da:0xba,_0x10d9f5:0xb3},_0x26f0dc=_0x154f44;_0x3eac4f[_0x26f0dc(0xc0)]&&_0x3eac4f[_0x26f0dc(_0x322756._0xcb7dc2)][_0x1185e3]&&_0x3eac4f['links'][_0x1185e3]['forEach'](function(_0x45a1d3){var _0xd182b7=_0x26f0dc;_0x5f404e[_0xd182b7(_0xd1fa5._0x2f95da)]({'url':_0x45a1d3[_0xd182b7(0x8a)],'name':_0xd182b7(_0xd1fa5._0x10d9f5),'player':_0x45a1d3['server'],'lang':_0x1185e3});});}),_0x5f404e;});}function tryFetchAll(_0x3941d5,_0xc17801,_0x5b6fe6,_0x1f472a,_0x485697,_0x534552,_0x274e75,_0x5d0def){var _0x481c0c={_0x2f8c72:0x82},_0x8697ca=_0x2a35f6;return fetchPurstream(_0x3941d5,_0xc17801,_0x5b6fe6,_0x1f472a,_0x485697,_0x534552)[_0x8697ca(0xa1)](function(_0x18b303){var _0x4eb6aa={_0xec5f91:0x9f},_0x2b561c=_0x8697ca;return Promise[_0x2b561c(0xa2)](_0x18b303['map'](function(_0x1ade2a){var _0x10482c=_0x2b561c;return resolveRedirect(_0x1ade2a[_0x10482c(0x8a)],_0xc17801)['then'](function(_0x2dcf49){var _0x8459a8=_0x10482c,_0x3f5d84=(_0x1ade2a['name']||'')[_0x8459a8(0xbc)](_0x8459a8(0xa7))!==-0x1?_0x8459a8(0x94):_0x8459a8(0x8d),_0x59bf78=(_0x1ade2a[_0x8459a8(_0x4eb6aa._0xec5f91)]||'')['indexOf']('VOST')!==-0x1?_0x8459a8(0x80):(_0x1ade2a['name']||'')['indexOf']('VF')!==-0x1?'VF':'Dual-Audio',_0x16424f=buildTitle(_0x274e75,_0x3f5d84,_0x59bf78,_0x1ade2a['format']||_0x8459a8(0xb6),null,null,_0x485697,_0x534552,_0x5d0def);return{'name':_0x8459a8(0xc1)+_0x3f5d84['toLowerCase']()+_0x8459a8(0xbb)+_0x59bf78,'title':_0x16424f,'size':_0x16424f,'description':_0x16424f,'url':_0x2dcf49,'quality':'','language':'','format':_0x1ade2a['format']||'m3u8','headers':{'User-Agent':'Mozilla/5.0'}};});}));})[_0x8697ca(_0x481c0c._0x2f8c72)](function(){var _0xa52aa0={_0x198cc4:0xa1};return fetchCpasmal(_0x3941d5,_0xc17801,_0x5b6fe6,_0x1f472a,_0x485697,_0x534552)['then'](function(_0x442c5e){var _0x29de33={_0x4e7c46:0xb1},_0x357a8f={_0x437d80:0x80,_0x8d02d5:0xb6,_0x4f6f9c:0xb9},_0x33cfe9=_0x2bf8;return Promise['all'](_0x442c5e[_0x33cfe9(0xa3)](0x0,0x5)[_0x33cfe9(0xc3)](function(_0x9f0a2c){return resolveEmbed(_0x9f0a2c['url'],_0xc17801)['then'](function(_0x413b29){var _0x2a4415=_0x2bf8;if(!_0x413b29)return null;var _0x2a772c=_0x9f0a2c['lang']&&_0x9f0a2c[_0x2a4415(0xa5)][_0x2a4415(0xa0)]()==='VOSTFR'?_0x2a4415(_0x357a8f._0x437d80):'VF',_0x5d7f53=buildTitle(_0x274e75,'HD',_0x2a772c,_0x2a4415(_0x357a8f._0x8d02d5),'',_0x9f0a2c[_0x2a4415(_0x357a8f._0x4f6f9c)],_0x485697,_0x534552,_0x5d0def);return{'name':'Movix\x20|\x20hd\x20|\x20'+_0x2a772c,'title':_0x5d7f53,'size':_0x5d7f53,'description':_0x5d7f53,'url':_0x413b29,'quality':'','language':'','format':_0x2a4415(_0x357a8f._0x8d02d5),'headers':{'Referer':_0xc17801}};});}))[_0x33cfe9(_0xa52aa0._0x198cc4)](function(_0xb72cb7){var _0x56126c=_0x33cfe9;return _0xb72cb7[_0x56126c(_0x29de33._0x4e7c46)](function(_0x1aafeb){return _0x1aafeb!==null;});});});});}function getStreams(_0x1cf2d2,_0x3e20a7,_0x4c17e8,_0x334912){var _0x7cb5dd={_0x1ef100:0xac,_0x23a1e0:0x90},_0x1cefbd=_0x2a35f6;return Promise['all']([getTmdbMetadata(_0x1cf2d2,_0x3e20a7),_0x3e20a7==='tv'?getEpisodeInfo(_0x1cf2d2,_0x4c17e8,_0x334912):Promise['resolve'](null),detectApi()])[_0x1cefbd(0xa1)](function(_0xd591cb){var _0x57d453=_0x1cefbd,_0x5e17ed=_0xd591cb[0x0],_0x21195e=_0xd591cb[0x1],_0x592f09=_0xd591cb[0x2];return tryFetchAll(_0x592f09[_0x57d453(_0x7cb5dd._0x1ef100)],_0x592f09[_0x57d453(_0x7cb5dd._0x23a1e0)],_0x1cf2d2,_0x3e20a7,_0x4c17e8,_0x334912,_0x5e17ed,_0x21195e);})['catch'](function(){return[];});}typeof module!==_0x2a35f6(0x95)&&module[_0x2a35f6(0xb2)]?module['exports']={'getStreams':getStreams}:global[_0x2a35f6(0xb5)]=getStreams;

// --- Morrow: quality labels (shared snippet, keep identical across providers) ---
// Every stream gets a real quality: HLS streams without one are read from the master playlist's
// highest RESOLUTION (width counts too: 1920x800 is 1080p), files from their name. A server that
// (same name and language) keeps its 480p/360p copies after its better ones; the list is sorted best quality first.
// At most 3 master playlists are read per request, and none when the provider answered within 2.5 s
// (a fast first answer matters more than a label; those streams stay "Auto").
(function () {
  var RANK = { "2160p": 6, "1440p": 5, "1080p": 4, "720p": 3, "480p": 2, "360p": 1 };
  function fromSize(w, h) {
    if (w >= 3200 || h >= 1600) return "2160p";
    if (w >= 2300 || h >= 1300) return "1440p";
    if (w >= 1700 || h >= 950) return "1080p";
    if (w >= 1100 || h >= 650) return "720p";
    if (w >= 760 || h >= 440) return "480p";
    return w || h ? "360p" : "";
  }
  function fromText(text) {
    var s = String(text || "");
    if (/2160p|\b4k\b|\buhd\b/i.test(s)) return "2160p";
    var m = s.match(/\b(1440|1080|720|576|480|360|240)p?\b/i);
    if (m) return m[1] === "576" ? "480p" : m[1] === "240" ? "360p" : m[1] + "p";
    m = s.match(/\b(\d{3,4})x(\d{3,4})\b/);
    return m ? fromSize(Number(m[1]), Number(m[2])) : "";
  }
  function known(q) { return !!RANK[String(q || "").toLowerCase()]; }
  function norm(q) {
    var s = String(q || "").toLowerCase();
    if (RANK[s]) return s;
    var t = fromText(s);
    return t || "";
  }
  function isHls(st) { return /\.m3u8(\?|$)|\/hls|m3u8/i.test(String(st.url || "")) || /m3u8|hls/i.test(String(st.type || "")); }
  function readMaster(st, ms) {
    var timer;
    var f = typeof fetch === "function" ? fetch : (typeof globalThis !== "undefined" ? globalThis.fetch : null);
    if (!f) return Promise.resolve("");
    var req = Promise.resolve(f(st.url, { headers: st.headers || {}, timeoutMs: Math.max(1000, ms) })).then(function (res) {
      return res && res.ok ? res.text() : "";
    }).then(function (text) {
      var best = 0, label = "";
      String(text || "").replace(/RESOLUTION=(\d+)x(\d+)/g, function (_, w, h) {
        var q = fromSize(Number(w), Number(h));
        if ((RANK[q] || 0) > best) { best = RANK[q]; label = q; }
        return _;
      });
      return label;
    }).catch(function () { return ""; });
    return Promise.race([req, new Promise(function (resolve) { timer = setTimeout(function () { resolve(""); }, ms); })])
      .then(function (v) { clearTimeout(timer); return v; });
  }
  function serverKey(st) {
    return String(st.language || "").toLowerCase() + "|" + String(st.name || "").replace(/\b(2160|1440|1080|720|576|480|360|240)p\b|\b4k\b|\bauto\b|\bhd\b|\bsd\b/gi, "").replace(/[\s·|\-\[\]()]+/g, " ").trim().toLowerCase();
  }
  function fix(list, started) {
    if (!Array.isArray(list) || !list.length) return list;
    var spent = Date.now() - started;
    var budget = spent > 3500 ? 500 : 1000;
    var jobs = [];
    var probes = 0;
    list.forEach(function (st) {
      if (!st || typeof st !== "object") return;
      var q = norm(st.quality);
      if (!q) q = fromText(st.name) || fromText(st.title) || fromText(st.url);
      if (q) { st.quality = q; return; }
      if (isHls(st) && probes < 3 && spent > 2500) {
        probes++;
        jobs.push(readMaster(st, budget).then(function (label) { st.quality = label || "Auto"; }));
      } else {
        st.quality = "Auto";
      }
    });
    return Promise.all(jobs).then(function () {
      var bestBy = {};
      list.forEach(function (st) {
        if (!st || typeof st !== "object") return;
        var k = serverKey(st);
        bestBy[k] = Math.max(bestBy[k] || 0, RANK[st.quality] || 0);
      });
      // Lower-quality copies are kept (listed after the better ones): they are fallbacks that play.
      var kept = list.slice();
      // Best quality first ("Auto" = adaptive, ranked with 1080p); ties keep the provider's order.
      return kept.map(function (st, i) { return { st: st, i: i }; }).sort(function (a, b) {
        var ra = a.st && a.st.quality === "Auto" ? 3.5 : (RANK[a.st && a.st.quality] || 0);
        var rb = b.st && b.st.quality === "Auto" ? 3.5 : (RANK[b.st && b.st.quality] || 0);
        return (rb - ra) || (a.i - b.i);
      }).map(function (x) { return x.st; });
    });
  }
  function wrap(fn) {
    if (typeof fn !== "function" || fn.__morrowQuality) return fn;
    var wrapped = function () {
      var started = Date.now();
      return Promise.resolve(fn.apply(this, arguments)).then(function (list) { return fix(list, started); }).catch(function () { return []; });
    };
    wrapped.__morrowQuality = true;
    return wrapped;
  }
  if (typeof module !== "undefined" && module.exports && typeof module.exports.getStreams === "function") {
    module.exports.getStreams = wrap(module.exports.getStreams);
  }
  var g = typeof globalThis !== "undefined" ? globalThis : typeof global !== "undefined" ? global : null;
  if (g && typeof g.getStreams === "function") g.getStreams = wrap(g.getStreams);
})();
// --- end quality labels ---

// --- Morrow: Hindi audio label (shared snippet, keep identical across providers) ---
// Puts "(Hindi)" at the front of every stream whose name/title/language says it carries
// Hindi audio, so viewers can spot Hindi links without trying each one.
(function () {
  var HINDI_RE = /\bhindi\b|\bhin\b|\[\s*hi\s*\]|\(\s*hi\s*\)|🇮🇳|हिन्दी|हिंदी/i;
  function isHindi(stream) {
    if (!stream || typeof stream !== "object") return false;
    var lang = String(stream.language || "").toLowerCase();
    if (lang === "hi" || lang === "hin" || lang.indexOf("hindi") !== -1) return true;
    return HINDI_RE.test(String(stream.name || "") + " " + String(stream.title || "") + " " + String(stream.description || ""));
  }
  function tag(list) {
    if (!Array.isArray(list)) return list;
    list.forEach(function (stream) {
      if (!isHindi(stream)) return;
      var name = String(stream.name || "");
      if (/^[​‌‍﻿]*\(Hindi\)/.test(name)) return;
      // Keep any leading zero-width sort tag in front.
      stream.name = name.replace(/^([​‌‍﻿]*)/, "$1(Hindi) ");
      if (!stream.language) stream.language = "hi";
    });
    return list;
  }
  function wrap(fn) {
    if (typeof fn !== "function" || fn.__morrowHindi) return fn;
    var wrapped = function () {
      return Promise.resolve(fn.apply(this, arguments)).then(tag);
    };
    wrapped.__morrowHindi = true;
    return wrapped;
  }
  if (typeof module !== "undefined" && module.exports && typeof module.exports.getStreams === "function") {
    module.exports.getStreams = wrap(module.exports.getStreams);
  }
  var g = typeof globalThis !== "undefined" ? globalThis : typeof global !== "undefined" ? global : null;
  if (g && typeof g.getStreams === "function") g.getStreams = wrap(g.getStreams);
})();


// --- Morrow: play check (shared snippet, keep identical across providers) ---
// Runs last on every stream list:
// 1. Play check (when MORROW_NET_CHECK is true for this provider): open each stream the way the
//    player does, with its own headers: HLS = playlist -> first variant -> first segment; files =
//    128 KB read 1 MB into the file. Dropped: HTTP errors, unreachable hosts, HTML/JSON error
//    pages, image-wrapped segments, ZIP archives, Drive mirrors over quota. Hosts reading under
//    0.2 MB/s stay, listed last. Checks run in parallel and never hold the answer more than
//    1.5 s: a link still being checked then is kept as "unknown", after the checked ones (a
//    Worker file mirror only if nothing checked out).
// 2. Status for the app: behaviorHints.morrowCheck = "ok" (media bytes read), "responds" (the URL
//    answered, media not confirmed) or "unknown" (not checked); behaviorHints.seekable = false
//    when the host ignores byte ranges.
// 3. Seek order: per file, range-capable links first, no-seek links (seekable=false) last, and a
//    no-seek link dropped when a seekable link to the same file answered.
// 4. Clean names (no emoji / "Working" / "Unverified" text, no zero-width sort tags) and a
//    clear Hindi label: "(Hindi) " in front and language "hi" for every stream with Hindi audio
//    (name/title/language, or a Hindi AUDIO rendition in the HLS master when it was read), and
//    for DUAL/MULTI-audio files of a Hindi-original title (TMDB original_language "hi").
var MORROW_NET_CHECK = false; // per provider: network play check on (true) or status/labels only (false)
(function () {
  if (typeof module === "undefined" || !module.exports || typeof module.exports.getStreams !== "function") return;
  var NET = typeof MORROW_NET_CHECK !== "undefined" && MORROW_NET_CHECK === true;
  var HINDI_RE = /\bhindi\b|\bhin\b|\[\s*hi\s*\]|\(\s*hi\s*\)|हिन्दी|हिंदी/i;
  // Hosts that ignore byte ranges (a Range GET answers 200): the player can't seek or resume.
  var NO_RANGE_RE = /^https:\/\/(video-downloads\.googleusercontent\.com|busycdn\.instadl\.rest)\/|^https:\/\/sun1\.warmsquare\.top\/(?![^?#]*m3u8)/i;
  var CHECK_MS = 1500, SLOW_BPS = 200000, SAMPLE = 131072;
  var inner = module.exports.getStreams;
  function hdrs(stream, extra) {
    var h = {}, src = (stream && stream.headers) || {};
    Object.keys(src).forEach(function (k) { if (src[k] != null && String(src[k]) !== "") h[k] = String(src[k]); });
    if (!Object.keys(h).some(function (k) { return k.toLowerCase() === "user-agent"; })) h["User-Agent"] = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
    return Object.assign(h, extra || {});
  }
  function get(url, headers, ms) { return fetch(url, { headers: headers, timeoutMs: Math.max(800, ms) }); }
  function bytes(res, max) {
    var len = Number(res.headers && res.headers.get && res.headers.get("content-length")) || 0;
    if (res.status === 200 && len > 4 * max) return Promise.resolve(null); // range ignored: don't pull the whole file
    if (typeof res.arrayBuffer === "function") return res.arrayBuffer().then(function (b) { return new Uint8Array(b); });
    return res.text().then(function (t) { var a = new Uint8Array(Math.min(t.length, max)); for (var i = 0; i < a.length; i++) a[i] = t.charCodeAt(i) & 255; return a; });
  }
  // HTTP errors are final; status 0 = no answer: a timeout is "unknown", a refused/unresolvable host is dead.
  function failed(res) {
    if (!res || !res.status) return /timed? ?out/i.test(String(res && res.statusText || "timeout")) ? { state: "unknown" } : { state: "dead" };
    return res.status >= 400 ? { state: "dead" } : null;
  }
  function head(a, n) { var s = ""; for (var i = 0; i < Math.min(n, a.length); i++) s += String.fromCharCode(a[i]); return s; }
  // "bad" = not media a player can read; "" = looks fine (or encrypted, which can't be judged).
  function badBytes(a, ct) {
    if (!a || !a.length) return "empty";
    var s = head(a, 64), t = s.replace(/^[\s﻿]+/, "").toLowerCase();
    if (/^<(!doctype|html|head|body|\?xml(?![\s\S]*mpd))/.test(t) || /^\{\s*"/.test(t) || /^error code/.test(t)) return "html/json";
    if (/^\x89png|^gif8|^\xff\xd8\xff|^bm/.test(s.toLowerCase()) || /^riff....webp/.test(s.toLowerCase())) return "image";
    if (/^pk\x03\x04/.test(s.toLowerCase()) || /zip|x-rar/.test(ct)) return "archive";
    return "";
  }
  function firstUri(text, base) {
    var lines = text.split(/\r?\n/).map(function (l) { return l.trim(); }), variant = false;
    for (var i = 0; i < lines.length; i++) {
      if (/^#EXT-X-STREAM-INF/.test(lines[i])) variant = true;
      else if (lines[i] && lines[i].charAt(0) !== "#") return { uri: new URL(lines[i], base).toString(), variant: variant };
    }
    return null;
  }
  // -> {state: "ok"|"dead"|"unknown", bps}
  async function check(stream, ms) {
    var t0 = Date.now(), left = function () { return ms - (Date.now() - t0); };
    var url = String(stream.url || "");
    var isHls = /m3u8|hls/i.test(String(stream.type || "")) || /\.m3u8|\/hls|\/playlist|master\.txt|\.txt(\?|$)|m3u8/i.test(url);
    var isDash = /mpd|dash/i.test(String(stream.type || "")) || /\.mpd(\?|$)/i.test(url);
    if (isDash) return { state: "unknown" };
    // Google's generated files ignore byte ranges (a check would pull the whole file); their providers check them.
    if (NO_RANGE_RE.test(url)) return { state: "skip" };
    if (!isHls) {
      // Files: a ranged read 1 MB in (Drive-backed mirrors over quota refuse it; tiny ranges pass).
      var res = await get(url, hdrs(stream, { Range: "bytes=1048576-" + (1048576 + SAMPLE - 1) }), left());
      if (res.status === 416) res = await get(url, hdrs(stream, { Range: "bytes=0-" + (SAMPLE - 1) }), left());
      if (failed(res)) return failed(res);
      var ct = String(res.headers.get("content-type") || "").toLowerCase();
      if (/text\/html|json/.test(ct)) return { state: "dead" };
      var t1 = Date.now(), body = await bytes(res, SAMPLE);
      if (!body) return { state: "responds", seekable: false };
      if (/^#EXTM3U/.test(head(body, 16).replace(/^[\s﻿]+/, ""))) isHls = true;
      else {
        if (res.status === 206 ? /html\/json|archive/.test(badBytes(body, ct)) : badBytes(body, ct)) return { state: "dead" };
        return { state: "ok", seekable: res.status === 206, bps: body.length / Math.max(0.05, (Date.now() - t0 - Math.min(t1 - t0, 300)) / 1000) };
      }
    }
    var cur = url, text = "", base = url, hindi = false;
    for (var hop = 0; hop < 3; hop++) {
      var r = await get(cur, hdrs(stream), left());
      if (failed(r)) return failed(r);
      base = r.url || cur;
      if ((Number(r.headers.get("content-length")) || 0) > 4 * SAMPLE) return { state: "responds" }; // a file, not a playlist
      text = String(await r.text()).replace(/^[\s﻿]+/, "");
      if (!/^#EXTM3U/.test(text)) return { state: "dead" };
      if (/#EXT-X-MEDIA:[^\n]*TYPE=AUDIO[^\n]*(LANGUAGE="(hi|hin|hindi)[^"]*"|NAME="[^"]*hindi)/i.test(text)) hindi = true;
      var next = firstUri(text, base);
      if (!next) return { state: "dead" };
      if (!next.variant) break;
      cur = next.uri;
    }
    var seg = firstUri(text, base);
    if (!seg || seg.variant) return { state: "responds", hindi: hindi };
    var mapUri = (text.match(/#EXT-X-MAP:[^\n]*URI="([^"]+)"/) || [])[1];
    var encrypted = /#EXT-X-KEY:METHOD=(AES|SAMPLE)/.test(text);
    var s0 = Date.now();
    var sr = await get(seg.uri, hdrs(stream, { Range: "bytes=0-" + (SAMPLE - 1) }), left());
    if (failed(sr)) return failed(sr);
    var sct = String(sr.headers.get("content-type") || "").toLowerCase();
    var s1 = Date.now(), sb = await bytes(sr, SAMPLE);
    if (!sb) return { state: "responds", hindi: hindi };
    var bad = badBytes(sb, sct);
    if (bad && !(encrypted && bad !== "empty" && !/html\/json/.test(bad))) return { state: "dead" };
    if (encrypted && bad) return { state: "responds", hindi: hindi };
    if (mapUri) { try { var mr = await get(new URL(mapUri, base).toString(), hdrs(stream), left()); if (failed(mr)) return failed(mr); } catch (e) {} }
    return { state: "ok", hindi: hindi, bps: sb.length / Math.max(0.05, (Date.now() - s0 - Math.min(s1 - s0, 300)) / 1000) };
  }

  // Check marks the providers used to put in names/titles ("✅ Working", "⚠️ Unverified", ...).
  // Emoji/pictographs (incl. flags) are removed from names and titles; plain text stays.
  var EMOJI_RE = /(?:[\u2190-\u21ff\u2300-\u23ff\u2460-\u24ff\u25a0-\u27bf\u2900-\u297f\u2b00-\u2bff\u3297\u3299]|\ud83c[\udc00-\udfff]|\ud83d[\udc00-\udfff]|\ud83e[\udc00-\udfff])[\ufe0e\ufe0f]?/g;
  function clean(text) {
    return String(text || "").replace(/[\u200b\u200c\u200d\ufeff]/g, "")
      .replace(/(\s*\|)?\s*(\u2705|\u2611\ufe0f?|\u2714\ufe0f?|\u26a0\ufe0f?)\s*(working|checked|verified|unverified|unchecked)?/gi, function (m, pipe) { return pipe ? "" : " "; })
      .replace(EMOJI_RE, " ").replace(/[\ufe0e\ufe0f]/g, "")
      .replace(/^[ \t]+/gm, "").replace(/[ \t]{2,}/g, " ").replace(/(\|[ \t]*){2,}/g, "| ").replace(/^[ \t]*[|\u2022\u00b7][ \t]*/gm, "")
      .replace(/[ \t]+$/gm, "").replace(/[ \t]*[|\u2022\u00b7]$/gm, "").replace(/[ \t]+$/gm, "").trim();
  }
  // Status when no network check ran here: a provider check mark means the URL answered.
  function hintState(s) {
    var t = String(s.name || "") + " " + String(s.title || "");
    if (/\u2705|\bworking\b|\bchecked\b/i.test(t) && !/unverified|unchecked/i.test(t)) return "responds";
    return "unknown";
  }
  function finish(s, v) {
    var bh = s.behaviorHints = Object.assign({}, s.behaviorHints || {});
    if (!bh.morrowCheck) {
      if (!v) bh.morrowCheck = hintState(s);
      else if (v.state === "ok") bh.morrowCheck = "ok";
      else if (v.state === "responds") bh.morrowCheck = "responds";
      else if (v.state === "skip") bh.morrowCheck = hintState(s) === "responds" ? "responds" : "unknown";
      else bh.morrowCheck = "unknown";
    }
    if (NO_RANGE_RE.test(String(s.url || "")) || (v && v.seekable === false)) bh.seekable = false;
    if (v && v.bps) bh.morrowSpeedMBps = Math.round(v.bps / 1e4) / 100;
    var rawText = String(s.name || "") + " " + String(s.title || "") + " " + String(s.description || "");
    s.name = clean(s.name);
    if (typeof s.title === "string") s.title = clean(s.title);
    if (typeof s.description === "string") s.description = clean(s.description);
    var lang = String(s.language || "").toLowerCase();
    var hindi = (v && v.hindi) || lang === "hi" || lang === "hin" || lang.indexOf("hindi") !== -1 ||
      HINDI_RE.test(rawText) || /\ud83c\uddee\ud83c\uddf3/.test(rawText);
    if (hindi) {
      if (!/^\(Hindi\)/.test(s.name)) s.name = ("(Hindi) " + s.name.replace(/\s*\(Hindi\)\s*/, " ")).trim();
      s.language = "hi";
    }
    return s;
  }
  // Hindi-original titles: their DUAL/MULTI-audio files carry Hindi even when the name doesn't say it.
  // One small TMDB request per provider call, started in parallel with the provider and cached.
  var ORIG_LANG = {};
  function originalLanguage(args) {
    var id = String(args[0] || "").replace(/^tmdb:/, ""), kind = args[1] === "movie" ? "movie" : "tv";
    if (!/^\d+$/.test(id) || !(args[1] === "movie" || args[1] === "tv" || args[1] === "series")) return Promise.resolve("");
    var key = kind + ":" + id;
    if (!ORIG_LANG[key]) {
      var apiKey = (typeof globalThis !== "undefined" && typeof globalThis.TMDB_API_KEY === "string" && globalThis.TMDB_API_KEY) || "439c478a771f35c05022f9feabcca01c";
      var timer;
      ORIG_LANG[key] = Promise.race([
        Promise.resolve(fetch("https://api.themoviedb.org/3/" + kind + "/" + id + "?api_key=" + apiKey, { timeoutMs: 2500 }))
          .then(function (r) { return r && r.ok ? r.json() : null; }).then(function (j) { return (j && j.original_language) || ""; }).catch(function () { return ""; }),
        new Promise(function (resolve) { timer = setTimeout(function () { resolve(""); }, 2500); })
      ]).then(function (v) { clearTimeout(timer); if (!v) delete ORIG_LANG[key]; return v; });
    }
    return ORIG_LANG[key];
  }
  async function tagHindiOriginal(list, args) {
    var dual = list.filter(function (s) {
      return s && typeof s === "object" && s.language !== "hi" &&
        /\bdual\b|\bmulti\b|dual[-_. ]?audio|multi[-_. ]?audio/i.test(String(s.name || "") + " " + String(s.title || "") + " " + String(s.url || ""));
    });
    if (!dual.length) return list;
    if ((await originalLanguage(args)) !== "hi") return list;
    dual.forEach(function (s) { s.language = "hi"; if (!/^\(Hindi\)/.test(String(s.name || ""))) s.name = ("(Hindi) " + String(s.name || "")).trim(); });
    return list;
  }

  // Seeking: per file, links that honour byte ranges come first (direct/R2/FSL/Pixeldrain, then
  // Worker mirrors), links that ignore ranges (Google "10Gbps" etc., seekable=false) last. A
  // no-seek link is dropped when a seekable link to the same file (same size or file name) answered.
  function fileKey(s) {
    var text = String(s.size || "") + " " + String(s.title || "") + " " + String(s.name || "");
    var m = text.match(/(\d+(?:\.\d+)?)\s*(GB|MB)\b/i);
    if (m) return "size:" + Number(m[1]).toFixed(1) + m[2].toUpperCase();
    var f = String(s.url || "").split(/[?#]/)[0].split("/").pop();
    try { f = decodeURIComponent(f); } catch (e) {}
    return /\.(mkv|mp4|avi|webm)$/i.test(f) ? "file:" + f.toLowerCase() : "";
  }
  function seekTier(s) {
    var bh = s.behaviorHints || {}, url = String(s.url || "");
    if (bh.seekable === false || NO_RANGE_RE.test(url)) return 3;
    if (bh.morrowSlow || /^https?:\/\/[^\/?#]+\.workers\.dev\//i.test(url)) return 2;
    return 1;
  }
  function seekOrder(list) {
    var seekableFiles = {};
    list.forEach(function (s) {
      if (!s || typeof s !== "object") return;
      var bh = s.behaviorHints || {}, k = fileKey(s);
      if (k && seekTier(s) < 3 && (bh.morrowCheck === "ok" || bh.morrowCheck === "responds")) seekableFiles[k] = true;
    });
    var kept = list.filter(function (s) {
      if (!s || typeof s !== "object") return true;
      var k = fileKey(s);
      return !(seekTier(s) === 3 && k && seekableFiles[k]);
    });
    return kept.map(function (s, i) { return { s: s, t: s && typeof s === "object" ? seekTier(s) : 1, i: i }; })
      .sort(function (a, b) { return (a.t - b.t) || (a.i - b.i); }).map(function (o) { return o.s; });
  }
  module.exports.getStreams = async function () {
    var args = Array.prototype.slice.call(arguments);
    // Started alongside the provider (not after it), so a fast answer never waits on TMDB.
    originalLanguage(args).catch(function () { return ""; });
    var list = await inner.apply(this, arguments);
    if (!Array.isArray(list) || !list.length) return Array.isArray(list) ? list : [];
    if (!NET) return seekOrder(await tagHindiOriginal(list.map(function (s) { return s && typeof s === "object" ? finish(s, null) : s; }), args));
    var ms = CHECK_MS;
    var verdicts = await Promise.all(list.map(function (s) {
      if (!s || !s.url || s.noPlayCheck) return Promise.resolve({ state: "skip" });
      var timer;
      return Promise.race([
        check(s, ms).catch(function () { return { state: "unknown" }; }),
        new Promise(function (resolve) { timer = setTimeout(function () { resolve({ state: "unknown" }); }, ms); })
      ]).then(function (v) { clearTimeout(timer); return v; });
    }));
    var out = [], anyOk = verdicts.some(function (v) { return v.state === "ok"; });
    list.forEach(function (s, i) {
      var v = verdicts[i];
      if (!s || v.state === "dead") return;
      // Unchecked Drive-index Worker mirrors ("/<hash>::<hash>/") are mostly over quota: keep them only if nothing checked out.
      if (v.state === "unknown" && anyOk && /^https?:\/\/[^\/?#]+\.workers\.dev\/[0-9a-f]{20,}::/i.test(String(s.url))) return;
      if (s.noPlayCheck) delete s.noPlayCheck;
      var slow = v.state === "ok" && v.bps > 0 && v.bps < SLOW_BPS;
      finish(s, v);
      if (slow) {
        s.behaviorHints.morrowSlow = true;
        s.title = String(s.title || "") + (s.title ? "\n" : "") + "Slow host (" + (v.bps / 1e6).toFixed(2) + " MB/s)";
      }
      out.push({ s: s, rank: v.state === "ok" ? (slow ? 2 : 0) : v.state === "unknown" ? 1 : 0.5, i: i });
    });
    out.sort(function (a, b) { return (a.rank - b.rank) || (a.i - b.i); });
    return seekOrder(await tagHindiOriginal(out.map(function (o) { return o.s; }), args));
  };
})();
// --- end play check ---
