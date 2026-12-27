// Перенос GLUE_JS из autoload/ysdk.gd без изменений: очередь событий SDK, которую YSDK опрашивает каждый кадр.
/* eslint-disable */
export function installGlue() {
(function () {
	if (window.GodotYSDK) { return; }
	var queue = [];
	var B = { ysdk: null, player: null };
	function push(name, data) { queue.push([name, data === undefined ? null : data]); }
	B.poll = function () {
		if (queue.length === 0) { return ""; }
		var s = JSON.stringify(queue);
		queue = [];
		return s;
	};
	function isAuth(p) {
		try {
			if (!p) { return false; }
			if (typeof p.isAuthorized === "function") { return !!p.isAuthorized(); }
			return p.getMode() !== "lite";
		} catch (e) { return false; }
	}
	function uid(p) { try { return p ? String(p.getUniqueID() || "") : ""; } catch (e) { return ""; } }
	function pushAuth(cancelled) {
		push("auth", { authorized: isAuth(B.player), id: uid(B.player), cancelled: !!cancelled });
	}
	B.init = function () {
		if (typeof YaGames === "undefined") { push("init_failed", "sdk.js not loaded"); return; }
		YaGames.init().then(function (ysdk) {
			B.ysdk = ysdk;
			var lang = "";
			try { lang = ysdk.environment.i18n.lang || ""; } catch (e) {}
			var device = "";
			try { device = String(ysdk.deviceInfo.type || ""); } catch (e) {}
			try {
				ysdk.on("game_api_pause", function () { push("api_pause", true); });
				ysdk.on("game_api_resume", function () { push("api_pause", false); });
			} catch (e) {}
			document.addEventListener("visibilitychange", function () { push("visible", !document.hidden); });
			push("init", { lang: lang, device: device });
			return ysdk.getPlayer({ scopes: false }).then(function (player) {
				B.player = player;
				pushAuth(false);
				return player.getData();
			}).then(function (data) {
				push("cloud", data || {});
			}).catch(function (err) {
				push("cloud_failed", String(err));
			});
		}).catch(function (err) {
			push("init_failed", String(err));
		});
	};
	B.loadingReady = function () {
		try { B.ysdk.features.LoadingAPI.ready(); } catch (e) {}
	};
	B.gameplay = function (active) {
		try {
			var api = B.ysdk.features.GameplayAPI;
			if (active) { api.start(); } else { api.stop(); }
		} catch (e) {}
	};
	B.showInterstitial = function () {
		try {
			B.ysdk.adv.showFullscreenAdv({ callbacks: {
				onOpen: function () { push("inter_open"); },
				onClose: function (wasShown) { push("inter_close", !!wasShown); },
				onError: function (e) { push("inter_close", false); },
				onOffline: function () { push("inter_close", false); }
			} });
		} catch (e) { push("inter_close", false); }
	};
	B.showRewarded = function () {
		try {
			B.ysdk.adv.showRewardedVideo({ callbacks: {
				onOpen: function () { push("rew_open"); },
				onRewarded: function () { push("rew_reward"); },
				onClose: function () { push("rew_close"); },
				onError: function (e) { push("rew_close"); }
			} });
		} catch (e) { push("rew_close"); }
	};
	B.showBanner = function () {
		function fail() { push("banner", { showing: false, reason: "error" }); }
		try {
			B.ysdk.adv.showBannerAdv().then(function (r) {
				push("banner", { showing: !!(r && r.stickyAdvIsShowing), reason: String((r && r.reason) || "") });
			}).catch(fail);
		} catch (e) { fail(); }
	};
	B.saveData = function (json) {
		if (!B.player) { return; }
		try { B.player.setData(JSON.parse(json), false).catch(function () {}); } catch (e) {}
	};
	B.setScore = function (name, score) {
		var y = B.ysdk;
		if (!y) { return; }
		try {
			var done = function () { push("score_set", { name: name, score: score }); };
			if (y.leaderboards && y.leaderboards.setScore) {
				y.leaderboards.setScore(name, score).then(done).catch(function () {});
			} else if (y.getLeaderboards) {
				y.getLeaderboards().then(function (lb) {
					return lb.setLeaderboardScore(name, score);
				}).then(done).catch(function () {});
			}
		} catch (e) {}
	};
	B.lbEntries = function (name, top, around) {
		function fail(code) { push("lb", { name: name, error: String((code && code.code) || code || "ERROR") }); }
		var y = B.ysdk;
		if (!y) { fail("NO_SDK"); return; }
		try {
			var opts = { quantityTop: top, includeUser: isAuth(B.player), quantityAround: around };
			var req;
			if (y.leaderboards && y.leaderboards.getEntries) {
				req = y.leaderboards.getEntries(name, opts);
			} else if (y.getLeaderboards) {
				req = y.getLeaderboards().then(function (lb) { return lb.getLeaderboardEntries(name, opts); });
			} else { fail("UNAVAILABLE"); return; }
			req.then(function (res) {
				res = res || {};
				var out = { name: name, userRank: Number(res.userRank) || 0, entries: [] };
				var list = res.entries || [];
				for (var i = 0; i < list.length; i++) {
					var e = list[i] || {};
					var pl = e.player || {};
					out.entries.push({ rank: Number(e.rank) || 0, score: Number(e.score) || 0,
						name: String(pl.publicName || ""), id: String(pl.uniqueID || "") });
				}
				push("lb", out);
			}).catch(fail);
		} catch (e) { fail(e); }
	};
	B.openAuth = function () {
		var y = B.ysdk;
		if (!y || !y.auth) { pushAuth(true); return; }
		try {
			y.auth.openAuthDialog().then(function () {
				return y.getPlayer({ scopes: false });
			}).then(function (player) {
				B.player = player;
				pushAuth(false);
				return player.getData().then(function (data) { push("cloud", data || {}); });
			}).catch(function () { pushAuth(true); });
		} catch (e) { pushAuth(true); }
	};
	B.loadFlags = function (defaultsJson) {
		var defaults = {};
		try { defaults = JSON.parse(defaultsJson) || {}; } catch (e) {}
		try {
			B.ysdk.getFlags({ defaultFlags: defaults }).then(function (flags) { push("flags", flags || {}); })
			.catch(function (err) { push("flags_failed", String(err)); });
		} catch (e) { push("flags_failed", String(e)); }
	};
	B.checkReview = function () {
		try {
			if (!B.ysdk.feedback) { push("can_review", { value: false, reason: "UNAVAILABLE" }); return; }
			B.ysdk.feedback.canReview().then(function (result) { push("can_review", result || { value: false }); })
			.catch(function (err) { push("can_review", { value: false, reason: String(err) }); });
		} catch (e) { push("can_review", { value: false, reason: String(e) }); }
	};
	B.requestReview = function () {
		try {
			if (!B.ysdk.feedback) { push("review", { value: false, reason: "UNAVAILABLE" }); return; }
			B.ysdk.feedback.canReview().then(function (result) {
				if (!result || !result.value) { push("review", result || { value: false }); return; }
				return B.ysdk.feedback.requestReview().then(function (answer) {
					push("review", answer || {});
				});
			}).catch(function (err) { push("review", { value: false, reason: String(err) }); });
		} catch (e) { push("review", { value: false, reason: String(e) }); }
	};
	// 21.7 (сессия 37): платежи. Каталог -> «catalog», покупки игрока -> «purchases» (их нет без входа в аккаунт —
	// тогда «purchases_failed», магазин всё равно открыт), оплата -> «purchase». Новый SDK — ysdk.payments, старый —
	// ysdk.getPayments(). Цена — как в каталоге (price «100 YAN», priceValue, код и картинка валюты).
	B.payments = null;
	function purchaseList(list) {
		var out = [];
		list = list || [];
		for (var i = 0; i < list.length; i++) {
			var p = list[i] || {};
			out.push({ id: String(p.productID || ""), token: String(p.purchaseToken || "") });
		}
		return out;
	}
	B.loadPurchases = function () {
		try {
			B.payments.getPurchases().then(function (list) { push("purchases", purchaseList(list)); })
			.catch(function (err) { push("purchases_failed", String((err && err.message) || err || "")); });
		} catch (e) { push("purchases_failed", String(e)); }
	};
	B.initPayments = function () {
		function fail(err) { push("pay_failed", String((err && err.message) || err || "error")); }
		try {
			var y = B.ysdk;
			var p = (y && y.payments && y.payments.getCatalog) ? Promise.resolve(y.payments)
				: (y && y.getPayments) ? y.getPayments({ signed: false }) : null;
			if (!p) { fail("UNAVAILABLE"); return; }
			p.then(function (payments) {
				B.payments = payments;
				return payments.getCatalog();
			}).then(function (list) {
				var out = [];
				list = list || [];
				for (var i = 0; i < list.length; i++) {
					var it = list[i] || {};
					var img = "";
					try { img = it.getPriceCurrencyImage ? String(it.getPriceCurrencyImage("medium") || "") : ""; } catch (e) {}
					out.push({ id: String(it.id || ""), title: String(it.title || ""), price: String(it.price || ""),
						value: String(it.priceValue || ""), currency: String(it.priceCurrencyCode || ""), currency_image: img });
				}
				push("catalog", out);
				B.loadPurchases();
			}).catch(fail);
		} catch (e) { fail(e); }
	};
	B.purchase = function (id) {
		function fail(err) { push("purchase", { id: id, ok: false, reason: String((err && err.message) || err || "") }); }
		try {
			B.payments.purchase({ id: id }).then(function (p) {
				p = p || {};
				push("purchase", { id: String(p.productID || id), ok: true, token: String(p.purchaseToken || "") });
			}).catch(fail);
		} catch (e) { fail(e); }
	};
	B.consume = function (token) {
		try { B.payments.consumePurchase(token).catch(function () {}); } catch (e) {}
	};
	B.hideBanner = function () {
		try { B.ysdk.adv.hideBannerAdv(); } catch (e) {}
	};
	window.GodotYSDK = B;
})();
}
