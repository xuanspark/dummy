(function() {
	// ../../上位机开发/python/普通版/frontend/node_modules/@vue/shared/dist/shared.esm-bundler.js
	/**
	* @vue/shared v3.5.46
	* (c) 2018-present Yuxi (Evan) You and Vue contributors
	* @license MIT
	**/
	// @__NO_SIDE_EFFECTS__
	function makeMap(str) {
		const map = /* @__PURE__ */ Object.create(null);
		for (const key of str.split(",")) map[key] = 1;
		return (val) => val in map;
	}
	var EMPTY_OBJ = {};
	var EMPTY_ARR = [];
	var NOOP = () => {};
	var NO = () => false;
	var isOn = (key) => key.charCodeAt(0) === 111 && key.charCodeAt(1) === 110 && (key.charCodeAt(2) > 122 || key.charCodeAt(2) < 97);
	var isModelListener = (key) => key.startsWith("onUpdate:");
	var extend = Object.assign;
	var remove = (arr, el) => {
		const i = arr.indexOf(el);
		if (i > -1) arr.splice(i, 1);
	};
	var hasOwnProperty$1 = Object.prototype.hasOwnProperty;
	var hasOwn = (val, key) => hasOwnProperty$1.call(val, key);
	var isArray = Array.isArray;
	var isMap = (val) => toTypeString(val) === "[object Map]";
	var isSet = (val) => toTypeString(val) === "[object Set]";
	var isDate = (val) => toTypeString(val) === "[object Date]";
	var isRegExp = (val) => toTypeString(val) === "[object RegExp]";
	var isFunction = (val) => typeof val === "function";
	var isString = (val) => typeof val === "string";
	var isSymbol = (val) => typeof val === "symbol";
	var isObject = (val) => val !== null && typeof val === "object";
	var isPromise = (val) => {
		return (isObject(val) || isFunction(val)) && isFunction(val.then) && isFunction(val.catch);
	};
	var objectToString = Object.prototype.toString;
	var toTypeString = (value) => objectToString.call(value);
	var toRawType = (value) => {
		return toTypeString(value).slice(8, -1);
	};
	var isPlainObject = (val) => toTypeString(val) === "[object Object]";
	var isIntegerKey = (key) => isString(key) && key !== "NaN" && key[0] !== "-" && "" + parseInt(key, 10) === key;
	var isReservedProp = /* @__PURE__ */ makeMap(",key,ref,ref_for,ref_key,onVnodeBeforeMount,onVnodeMounted,onVnodeBeforeUpdate,onVnodeUpdated,onVnodeBeforeUnmount,onVnodeUnmounted");
	var STRING_CACHE_MAX_SIZE = 1e4;
	var cacheStringFunction = (fn) => {
		let cache = /* @__PURE__ */ Object.create(null);
		let size = 0;
		return ((str) => {
			const hit = cache[str];
			if (hit !== void 0) return hit;
			if (++size > STRING_CACHE_MAX_SIZE) {
				cache = /* @__PURE__ */ Object.create(null);
				size = 1;
			}
			return cache[str] = fn(str);
		});
	};
	var camelizeRE = /-\w/g;
	var camelize = /* @__PURE__ */ cacheStringFunction((str) => {
		return str.replace(camelizeRE, (c) => c.slice(1).toUpperCase());
	});
	var hyphenateRE = /\B([A-Z])/g;
	var hyphenate = /* @__PURE__ */ cacheStringFunction((str) => str.replace(hyphenateRE, "-$1").toLowerCase());
	var capitalize = /* @__PURE__ */ cacheStringFunction((str) => {
		return str.charAt(0).toUpperCase() + str.slice(1);
	});
	var toHandlerKey = /* @__PURE__ */ cacheStringFunction((str) => {
		return str ? `on${capitalize(str)}` : ``;
	});
	var hasChanged = (value, oldValue) => !Object.is(value, oldValue);
	var invokeArrayFns = (fns, ...arg) => {
		for (let i = 0; i < fns.length; i++) fns[i](...arg);
	};
	var def = (obj, key, value, writable = false) => {
		Object.defineProperty(obj, key, {
			configurable: true,
			enumerable: false,
			writable,
			value
		});
	};
	var looseToNumber = (val) => {
		const n = parseFloat(val);
		return isNaN(n) ? val : n;
	};
	var _globalThis;
	var getGlobalThis = () => {
		return _globalThis || (_globalThis = typeof globalThis !== "undefined" ? globalThis : typeof self !== "undefined" ? self : typeof window !== "undefined" ? window : typeof global !== "undefined" ? global : {});
	};
	function normalizeStyle(value) {
		if (isArray(value)) {
			const res = {};
			for (let i = 0; i < value.length; i++) {
				const item = value[i];
				const normalized = isString(item) ? parseStringStyle(item) : normalizeStyle(item);
				if (normalized) for (const key in normalized) res[key] = normalized[key];
			}
			return res;
		} else if (isString(value) || isObject(value)) return value;
	}
	var listDelimiterRE = /;(?![^(]*\))/g;
	var propertyDelimiterRE = /:([^]+)/;
	var styleCommentRE = /"(?:[^"\\]|\\[^])*"|'(?:[^'\\]|\\[^])*'|\\[^]|\/\*[^]*?\*\//g;
	function parseStringStyle(cssText) {
		const ret = {};
		cssText.replace(styleCommentRE, (match) => match.startsWith("/*") ? "" : match).split(listDelimiterRE).forEach((item) => {
			if (item) {
				const tmp = item.split(propertyDelimiterRE);
				tmp.length > 1 && (ret[tmp[0].trim()] = tmp[1].trim());
			}
		});
		return ret;
	}
	function normalizeClass(value) {
		let res = "";
		if (isString(value)) res = value;
		else if (isArray(value)) for (let i = 0; i < value.length; i++) {
			const normalized = normalizeClass(value[i]);
			if (normalized) res += normalized + " ";
		}
		else if (isObject(value)) {
			for (const name in value) if (value[name]) res += name + " ";
		}
		return res.trim();
	}
	var isSpecialBooleanAttr = /* @__PURE__ */ makeMap(`itemscope,allowfullscreen,disablepictureinpicture,disableremoteplayback,formnovalidate,ismap,nomodule,novalidate,playsinline,readonly`);
	function includeBooleanAttr(value) {
		return !!value || value === "";
	}
	function looseCompareArrays(a, b, seen) {
		if (a.length !== b.length) return false;
		let equal = true;
		for (let i = 0; equal && i < a.length; i++) equal = looseEqual(a[i], b[i], seen);
		return equal;
	}
	function looseCompareCollections(a, b, seen) {
		if (a.size !== b.size) return false;
		const candidates = Array.from(b);
		const matched = new Uint8Array(candidates.length);
		for (const item of a) {
			let index = -1;
			for (let i = 0; i < candidates.length; i++) if (!matched[i] && looseEqual(item, candidates[i], seen)) {
				index = i;
				break;
			}
			if (index < 0) return false;
			matched[index] = 1;
		}
		return true;
	}
	function looseCompareObjects(a, b, seen) {
		let aValidType = isMap(a);
		let bValidType = isMap(b);
		if (aValidType || bValidType) return aValidType && bValidType ? looseCompareCollections(a, b, seen) : false;
		aValidType = isSet(a);
		bValidType = isSet(b);
		if (aValidType || bValidType) return aValidType && bValidType ? looseCompareCollections(a, b, seen) : false;
		if (Object.keys(a).length !== Object.keys(b).length) return false;
		for (const key in a) {
			const aHasKey = hasOwn(a, key);
			const bHasKey = hasOwn(b, key);
			if (aHasKey && !bHasKey || !aHasKey && bHasKey || !looseEqual(a[key], b[key], seen)) return false;
		}
		return toComparableString(a) === toComparableString(b);
	}
	function looseCompareNested(a, b, seen, compare) {
		if (!seen) seen = [/* @__PURE__ */ new Map(), /* @__PURE__ */ new Map()];
		const [seenA, seenB] = seen;
		if (seenA.has(a) || seenB.has(b)) return seenA.get(a) === b && seenB.get(b) === a;
		seenA.set(a, b);
		seenB.set(b, a);
		const equal = compare(a, b, seen);
		seenA.delete(a);
		seenB.delete(b);
		return equal;
	}
	function looseEqual(a, b, seen) {
		if (a === b) return true;
		let aValidType = isDate(a);
		let bValidType = isDate(b);
		if (aValidType || bValidType) return aValidType && bValidType ? a.getTime() === b.getTime() : false;
		aValidType = isSymbol(a);
		bValidType = isSymbol(b);
		if (aValidType || bValidType) return a === b;
		aValidType = isArray(a);
		bValidType = isArray(b);
		if (aValidType || bValidType) return aValidType && bValidType ? looseCompareNested(a, b, seen, looseCompareArrays) : false;
		aValidType = isObject(a);
		bValidType = isObject(b);
		if (aValidType || bValidType) {
			if (!aValidType || !bValidType) return false;
			return looseCompareNested(a, b, seen, looseCompareObjects);
		}
		return String(a) === String(b);
	}
	function looseIndexOf(arr, val) {
		return arr.findIndex((item) => looseEqual(item, val));
	}
	function toComparableString(value) {
		return Object.getPrototypeOf(value) === null && value[Symbol.toPrimitive] == null && typeof value.toString !== "function" && typeof value.valueOf !== "function" ? toTypeString(value) : String(value);
	}
	var isRef$1 = (val) => {
		return !!(val && val["__v_isRef"] === true);
	};
	var toDisplayString = (val) => {
		return isString(val) ? val : val == null ? "" : isArray(val) || isObject(val) && (val.toString === objectToString || !isFunction(val.toString)) ? isRef$1(val) ? toDisplayString(val.value) : JSON.stringify(val, replacer, 2) : String(val);
	};
	var replacer = (_key, val) => {
		if (isRef$1(val)) return replacer(_key, val.value);
		else if (isMap(val)) return { [`Map(${val.size})`]: [...val.entries()].reduce((entries, [key, val2], i) => {
			entries[stringifySymbol(key, i) + " =>"] = val2;
			return entries;
		}, {}) };
		else if (isSet(val)) return { [`Set(${val.size})`]: [...val.values()].map((v) => stringifySymbol(v)) };
		else if (isSymbol(val)) return stringifySymbol(val);
		else if (isObject(val) && !isArray(val) && !isPlainObject(val)) return String(val);
		return val;
	};
	var stringifySymbol = (v, i = "") => {
		var _a;
		return isSymbol(v) ? `Symbol(${(_a = v.description) != null ? _a : i})` : v;
	};
	// ../../上位机开发/python/普通版/frontend/node_modules/@vue/reactivity/dist/reactivity.esm-bundler.js
	/**
	* @vue/reactivity v3.5.46
	* (c) 2018-present Yuxi (Evan) You and Vue contributors
	* @license MIT
	**/
	var activeEffectScope;
	var EffectScope = class {
		constructor(detached = false) {
			this.detached = detached;
			/**
			* @internal
			*/
			this._active = true;
			/**
			* @internal track `on` calls, allow `on` call multiple times
			*/
			this._on = 0;
			/**
			* @internal
			*/
			this.effects = [];
			/**
			* @internal
			*/
			this.cleanups = [];
			this._isPaused = false;
			this._warnOnRun = true;
			this.__v_skip = true;
			if (!detached && activeEffectScope) {
				if (activeEffectScope.active) {
					this.parent = activeEffectScope;
					this.index = (activeEffectScope.scopes || (activeEffectScope.scopes = [])).push(this) - 1;
				} else {
					this._active = false;
					this._warnOnRun = false;
				}
			}
		}
		get active() {
			return this._active;
		}
		pause() {
			if (this._active) {
				this._isPaused = true;
				let i, l;
				if (this.scopes) {
					const scopes = this.scopes.slice();
					for (i = 0, l = scopes.length; i < l; i++) scopes[i].pause();
				}
				for (i = 0, l = this.effects.length; i < l; i++) this.effects[i].pause();
			}
		}
		/**
		* Resumes the effect scope, including all child scopes and effects.
		*/
		resume() {
			if (this._active) {
				if (this._isPaused) {
					this._isPaused = false;
					let i, l;
					if (this.scopes) {
						const scopes = this.scopes.slice();
						for (i = 0, l = scopes.length; i < l; i++) scopes[i].resume();
					}
					const effects = this.effects.slice();
					for (i = 0, l = effects.length; i < l; i++) effects[i].resume();
				}
			}
		}
		run(fn) {
			if (this._active) {
				const currentEffectScope = activeEffectScope;
				try {
					activeEffectScope = this;
					return fn();
				} finally {
					activeEffectScope = currentEffectScope;
				}
			}
		}
		/**
		* This should only be called on non-detached scopes
		* @internal
		*/
		on() {
			if (++this._on === 1) {
				this.prevScope = activeEffectScope;
				activeEffectScope = this;
			}
		}
		/**
		* This should only be called on non-detached scopes
		* @internal
		*/
		off() {
			if (this._on > 0 && --this._on === 0) {
				if (activeEffectScope === this) activeEffectScope = this.prevScope;
				else {
					let current = activeEffectScope;
					while (current) {
						if (current.prevScope === this) {
							current.prevScope = this.prevScope;
							break;
						}
						current = current.prevScope;
					}
				}
				this.prevScope = void 0;
			}
		}
		stop(fromParent) {
			if (this._active) {
				this._active = false;
				let i, l;
				for (i = 0, l = this.effects.length; i < l; i++) this.effects[i].stop();
				this.effects.length = 0;
				for (i = 0, l = this.cleanups.length; i < l; i++) this.cleanups[i]();
				this.cleanups.length = 0;
				if (this.scopes) {
					const scopes = this.scopes.slice();
					for (i = 0, l = scopes.length; i < l; i++) scopes[i].stop(true);
					this.scopes.length = 0;
				}
				if (!this.detached && this.parent && !fromParent) {
					const last = this.parent.scopes.pop();
					if (last && last !== this) {
						this.parent.scopes[this.index] = last;
						last.index = this.index;
					}
				}
				this.parent = void 0;
			}
		}
	};
	function getCurrentScope() {
		return activeEffectScope;
	}
	var activeSub;
	var pausedQueueEffects = /* @__PURE__ */ new WeakSet();
	var ReactiveEffect = class {
		constructor(fn) {
			this.fn = fn;
			/**
			* @internal
			*/
			this.deps = void 0;
			/**
			* @internal
			*/
			this.depsTail = void 0;
			/**
			* @internal
			*/
			this.flags = 5;
			/**
			* @internal
			*/
			this.next = void 0;
			/**
			* @internal
			*/
			this.cleanup = void 0;
			this.scheduler = void 0;
			if (activeEffectScope) {
				if (activeEffectScope.active) activeEffectScope.effects.push(this);
				else this.flags &= -2;
			}
		}
		pause() {
			this.flags |= 64;
		}
		resume() {
			if (this.flags & 64) {
				this.flags &= -65;
				if (pausedQueueEffects.has(this)) {
					pausedQueueEffects.delete(this);
					this.trigger();
				}
			}
		}
		/**
		* @internal
		*/
		notify() {
			if (this.flags & 2 && !(this.flags & 32)) return;
			if (!(this.flags & 8)) batch(this);
		}
		run() {
			if (!(this.flags & 1)) return this.fn();
			this.flags |= 2;
			cleanupEffect(this);
			prepareDeps(this);
			const prevEffect = activeSub;
			const prevShouldTrack = shouldTrack;
			activeSub = this;
			shouldTrack = true;
			try {
				return this.fn();
			} finally {
				cleanupDeps(this);
				activeSub = prevEffect;
				shouldTrack = prevShouldTrack;
				this.flags &= -3;
			}
		}
		stop() {
			if (this.flags & 1) {
				for (let link = this.deps; link; link = link.nextDep) removeSub(link);
				this.deps = this.depsTail = void 0;
				cleanupEffect(this);
				this.onStop && this.onStop();
				this.flags &= -2;
			}
		}
		trigger() {
			if (this.flags & 64) pausedQueueEffects.add(this);
			else if (this.scheduler) this.scheduler();
			else this.runIfDirty();
		}
		/**
		* @internal
		*/
		runIfDirty() {
			if (isDirty(this)) this.run();
		}
		get dirty() {
			return isDirty(this);
		}
	};
	var batchDepth = 0;
	var batchedSub;
	var batchedComputed;
	function batch(sub, isComputed = false) {
		sub.flags |= 8;
		if (isComputed) {
			sub.next = batchedComputed;
			batchedComputed = sub;
			return;
		}
		sub.next = batchedSub;
		batchedSub = sub;
	}
	function startBatch() {
		batchDepth++;
	}
	function endBatch() {
		if (--batchDepth > 0) return;
		if (batchedComputed) {
			let e = batchedComputed;
			batchedComputed = void 0;
			while (e) {
				const next = e.next;
				e.next = void 0;
				e.flags &= -9;
				e = next;
			}
		}
		let error;
		while (batchedSub) {
			let e = batchedSub;
			batchedSub = void 0;
			while (e) {
				const next = e.next;
				e.next = void 0;
				e.flags &= -9;
				if (e.flags & 1) try {
					e.trigger();
				} catch (err) {
					if (!error) error = err;
				}
				e = next;
			}
		}
		if (error) throw error;
	}
	function prepareDeps(sub) {
		for (let link = sub.deps; link; link = link.nextDep) {
			link.version = -1;
			link.prevActiveLink = link.dep.activeLink;
			link.dep.activeLink = link;
		}
	}
	function cleanupDeps(sub) {
		let head;
		let tail = sub.depsTail;
		let link = tail;
		while (link) {
			const prev = link.prevDep;
			if (link.version === -1) {
				if (link === tail) tail = prev;
				removeSub(link);
				removeDep(link);
			} else head = link;
			link.dep.activeLink = link.prevActiveLink;
			link.prevActiveLink = void 0;
			link = prev;
		}
		sub.deps = head;
		sub.depsTail = tail;
	}
	function isDirty(sub) {
		for (let link = sub.deps; link; link = link.nextDep) if (link.dep.version !== link.version || link.dep.computed && (refreshComputed(link.dep.computed) || link.dep.version !== link.version)) return true;
		if (sub._dirty) return true;
		return false;
	}
	function refreshComputed(computed) {
		if (computed.flags & 4 && !(computed.flags & 16)) return;
		computed.flags &= -17;
		if (computed.globalVersion === globalVersion) return;
		computed.globalVersion = globalVersion;
		if (!computed.isSSR && computed.flags & 128 && (!computed.deps && !computed._dirty || !isDirty(computed))) return;
		computed.flags |= 2;
		const dep = computed.dep;
		const prevSub = activeSub;
		const prevShouldTrack = shouldTrack;
		activeSub = computed;
		shouldTrack = true;
		try {
			prepareDeps(computed);
			const value = computed.fn(computed._value);
			if (dep.version === 0 || hasChanged(value, computed._value)) {
				computed.flags |= 128;
				computed._value = value;
				dep.version++;
			}
		} catch (err) {
			dep.version++;
			throw err;
		} finally {
			activeSub = prevSub;
			shouldTrack = prevShouldTrack;
			cleanupDeps(computed);
			computed.flags &= -3;
		}
	}
	function removeSub(link, soft = false) {
		const { dep, prevSub, nextSub } = link;
		if (prevSub) {
			prevSub.nextSub = nextSub;
			link.prevSub = void 0;
		}
		if (nextSub) {
			nextSub.prevSub = prevSub;
			link.nextSub = void 0;
		}
		if (dep.subs === link) {
			dep.subs = prevSub;
			if (!prevSub && dep.computed) {
				dep.computed.flags &= -5;
				for (let l = dep.computed.deps; l; l = l.nextDep) removeSub(l, true);
			}
		}
		if (!soft && !--dep.sc && dep.map) dep.map.delete(dep.key);
	}
	function removeDep(link) {
		const { prevDep, nextDep } = link;
		if (prevDep) {
			prevDep.nextDep = nextDep;
			link.prevDep = void 0;
		}
		if (nextDep) {
			nextDep.prevDep = prevDep;
			link.nextDep = void 0;
		}
	}
	var shouldTrack = true;
	var trackStack = [];
	function pauseTracking() {
		trackStack.push(shouldTrack);
		shouldTrack = false;
	}
	function resetTracking() {
		const last = trackStack.pop();
		shouldTrack = last === void 0 ? true : last;
	}
	function cleanupEffect(e) {
		const { cleanup } = e;
		e.cleanup = void 0;
		if (cleanup) {
			const prevSub = activeSub;
			activeSub = void 0;
			try {
				cleanup();
			} finally {
				activeSub = prevSub;
			}
		}
	}
	var globalVersion = 0;
	var Link = class {
		constructor(sub, dep) {
			this.sub = sub;
			this.dep = dep;
			this.version = dep.version;
			this.nextDep = this.prevDep = this.nextSub = this.prevSub = this.prevActiveLink = void 0;
		}
	};
	var Dep = class {
		constructor(computed) {
			this.computed = computed;
			this.version = 0;
			/**
			* Link between this dep and the current active effect
			*/
			this.activeLink = void 0;
			/**
			* Doubly linked list representing the subscribing effects (tail)
			*/
			this.subs = void 0;
			/**
			* For object property deps cleanup
			*/
			this.map = void 0;
			this.key = void 0;
			/**
			* Subscriber counter
			*/
			this.sc = 0;
			/**
			* @internal
			*/
			this.__v_skip = true;
		}
		track(debugInfo) {
			if (!activeSub || !shouldTrack || activeSub === this.computed) return;
			let link = this.activeLink;
			if (link === void 0 || link.sub !== activeSub) {
				link = this.activeLink = new Link(activeSub, this);
				if (!activeSub.deps) activeSub.deps = activeSub.depsTail = link;
				else {
					link.prevDep = activeSub.depsTail;
					activeSub.depsTail.nextDep = link;
					activeSub.depsTail = link;
				}
				addSub(link);
			} else if (link.version === -1) {
				link.version = this.version;
				if (link.nextDep) {
					const next = link.nextDep;
					next.prevDep = link.prevDep;
					if (link.prevDep) link.prevDep.nextDep = next;
					link.prevDep = activeSub.depsTail;
					link.nextDep = void 0;
					activeSub.depsTail.nextDep = link;
					activeSub.depsTail = link;
					if (activeSub.deps === link) activeSub.deps = next;
				}
			}
			return link;
		}
		trigger(debugInfo) {
			this.version++;
			globalVersion++;
			this.notify(debugInfo);
		}
		notify(debugInfo) {
			startBatch();
			try {
				for (let link = this.subs; link; link = link.prevSub) if (link.sub.notify()) link.sub.dep.notify();
			} finally {
				endBatch();
			}
		}
	};
	function addSub(link) {
		link.dep.sc++;
		if (link.sub.flags & 4) {
			const computed = link.dep.computed;
			if (computed && !link.dep.subs) {
				computed.flags |= 20;
				for (let l = computed.deps; l; l = l.nextDep) addSub(l);
			}
			const currentTail = link.dep.subs;
			if (currentTail !== link) {
				link.prevSub = currentTail;
				if (currentTail) currentTail.nextSub = link;
			}
			link.dep.subs = link;
		}
	}
	var targetMap = /* @__PURE__ */ new WeakMap();
	var ITERATE_KEY = /* @__PURE__ */ Symbol("");
	var MAP_KEY_ITERATE_KEY = /* @__PURE__ */ Symbol("");
	var ARRAY_ITERATE_KEY = /* @__PURE__ */ Symbol("");
	function track(target, type, key) {
		if (shouldTrack && activeSub) {
			let depsMap = targetMap.get(target);
			if (!depsMap) targetMap.set(target, depsMap = /* @__PURE__ */ new Map());
			let dep = depsMap.get(key);
			if (!dep) {
				depsMap.set(key, dep = new Dep());
				dep.map = depsMap;
				dep.key = key;
			}
			dep.track();
		}
	}
	function trigger(target, type, key, newValue, oldValue, oldTarget) {
		const depsMap = targetMap.get(target);
		if (!depsMap) {
			globalVersion++;
			return;
		}
		const run = (dep) => {
			if (dep) dep.trigger();
		};
		startBatch();
		if (type === "clear") depsMap.forEach(run);
		else {
			const targetIsArray = isArray(target);
			const isArrayIndex = targetIsArray && isIntegerKey(key);
			if (targetIsArray && key === "length") {
				const newLength = Number(newValue);
				depsMap.forEach((dep, key2) => {
					if (key2 === "length" || key2 === ARRAY_ITERATE_KEY || !isSymbol(key2) && key2 >= newLength) run(dep);
				});
			} else {
				if (key !== void 0 || depsMap.has(void 0)) run(depsMap.get(key));
				if (isArrayIndex) run(depsMap.get(ARRAY_ITERATE_KEY));
				switch (type) {
					case "add":
						if (!targetIsArray) {
							run(depsMap.get(ITERATE_KEY));
							if (isMap(target)) run(depsMap.get(MAP_KEY_ITERATE_KEY));
						} else if (isArrayIndex) run(depsMap.get("length"));
						break;
					case "delete":
						if (!targetIsArray) {
							run(depsMap.get(ITERATE_KEY));
							if (isMap(target)) run(depsMap.get(MAP_KEY_ITERATE_KEY));
						}
						break;
					case "set": if (isMap(target)) run(depsMap.get(ITERATE_KEY));
				}
			}
		}
		endBatch();
	}
	function reactiveReadArray(array) {
		const raw = /* @__PURE__ */ toRaw(array);
		if (raw === array) return raw;
		track(raw, "iterate", ARRAY_ITERATE_KEY);
		if (/* @__PURE__ */ isShallow(array)) return raw;
		if (!/* @__PURE__ */ isReadonly(array)) return raw.map(toReactive);
		return /* @__PURE__ */ isReactive(array) ? raw.map((item) => toReadonly(toReactive(item))) : raw.map(toReadonly);
	}
	function shallowReadArray(arr) {
		track(arr = /* @__PURE__ */ toRaw(arr), "iterate", ARRAY_ITERATE_KEY);
		return arr;
	}
	function toWrapped(target, item) {
		if (/* @__PURE__ */ isReadonly(target)) return /* @__PURE__ */ isReactive(target) ? toReadonly(toReactive(item)) : toReadonly(item);
		return toReactive(item);
	}
	var arrayInstrumentations = {
		__proto__: null,
		[Symbol.iterator]() {
			return iterator(this, Symbol.iterator, (item) => toWrapped(this, item));
		},
		concat(...args) {
			return reactiveReadArray(this).concat(...args.map((x) => isArray(x) ? reactiveReadArray(x) : x));
		},
		entries() {
			return iterator(this, "entries", (value) => {
				value[1] = toWrapped(this, value[1]);
				return value;
			});
		},
		every(fn, thisArg) {
			return apply(this, "every", fn, thisArg, void 0, arguments);
		},
		filter(fn, thisArg) {
			return apply(this, "filter", fn, thisArg, (v) => v.map((item) => toWrapped(this, item)), arguments);
		},
		find(fn, thisArg) {
			return apply(this, "find", fn, thisArg, (item) => toWrapped(this, item), arguments);
		},
		findIndex(fn, thisArg) {
			return apply(this, "findIndex", fn, thisArg, void 0, arguments);
		},
		findLast(fn, thisArg) {
			return apply(this, "findLast", fn, thisArg, (item) => toWrapped(this, item), arguments);
		},
		findLastIndex(fn, thisArg) {
			return apply(this, "findLastIndex", fn, thisArg, void 0, arguments);
		},
		forEach(fn, thisArg) {
			return apply(this, "forEach", fn, thisArg, void 0, arguments);
		},
		includes(...args) {
			return searchProxy(this, "includes", args);
		},
		indexOf(...args) {
			return searchProxy(this, "indexOf", args);
		},
		join(separator) {
			return reactiveReadArray(this).join(separator);
		},
		lastIndexOf(...args) {
			return searchProxy(this, "lastIndexOf", args);
		},
		map(fn, thisArg) {
			return apply(this, "map", fn, thisArg, void 0, arguments);
		},
		pop() {
			return noTracking(this, "pop");
		},
		push(...args) {
			return noTracking(this, "push", args);
		},
		reduce(fn, ...args) {
			return reduce(this, "reduce", fn, args);
		},
		reduceRight(fn, ...args) {
			return reduce(this, "reduceRight", fn, args);
		},
		shift() {
			return noTracking(this, "shift");
		},
		some(fn, thisArg) {
			return apply(this, "some", fn, thisArg, void 0, arguments);
		},
		splice(...args) {
			return noTracking(this, "splice", args);
		},
		toReversed() {
			return reactiveReadArray(this).toReversed();
		},
		toSorted(comparer) {
			return reactiveReadArray(this).toSorted(comparer);
		},
		toSpliced(...args) {
			return reactiveReadArray(this).toSpliced(...args);
		},
		unshift(...args) {
			return noTracking(this, "unshift", args);
		},
		values() {
			return iterator(this, "values", (item) => toWrapped(this, item));
		}
	};
	function iterator(self, method, wrapValue) {
		const arr = shallowReadArray(self);
		const methodFn = arr[method];
		const iter = methodFn.call(arr);
		if (arr !== self && !/* @__PURE__ */ isShallow(self)) {
			if (iter[Symbol.toStringTag] === "Array Iterator") {
				const wrapped = Object.create(Object.getPrototypeOf(iter));
				wrapped.next = () => wrapResult(iter.next(), wrapValue);
				if (methodFn !== arrayProto[method]) Object.defineProperties(wrapped, {
					return: { get() {
						const fn = iter.return;
						return typeof fn === "function" ? fn.bind(iter) : fn;
					} },
					throw: { get() {
						const fn = iter.throw;
						return typeof fn === "function" ? fn.bind(iter) : fn;
					} }
				});
				return wrapped;
			}
			iter._next = iter.next;
			iter.next = () => wrapResult(iter._next(), wrapValue);
		}
		return iter;
	}
	function wrapResult(result, wrapValue) {
		if (!result.done) result.value = wrapValue(result.value);
		return result;
	}
	var arrayProto = Array.prototype;
	function apply(self, method, fn, thisArg, wrappedRetFn, args) {
		const arr = shallowReadArray(self);
		const needsWrap = arr !== self && !/* @__PURE__ */ isShallow(self);
		const methodFn = arr[method];
		if (methodFn !== arrayProto[method]) {
			const result2 = methodFn.apply(self, args);
			return needsWrap ? toReactive(result2) : result2;
		}
		let wrappedFn = fn;
		if (arr !== self) {
			if (needsWrap) wrappedFn = function(item, index) {
				return fn.call(this, toWrapped(self, item), index, self);
			};
			else if (fn.length > 2) wrappedFn = function(item, index) {
				return fn.call(this, item, index, self);
			};
		}
		const result = methodFn.call(arr, wrappedFn, thisArg);
		return needsWrap && wrappedRetFn ? wrappedRetFn(result) : result;
	}
	function reduce(self, method, fn, args) {
		const arr = shallowReadArray(self);
		const needsWrap = arr !== self && !/* @__PURE__ */ isShallow(self);
		let wrappedFn = fn;
		let wrapInitialAccumulator = false;
		if (arr !== self) {
			if (needsWrap) {
				wrapInitialAccumulator = args.length === 0;
				wrappedFn = function(acc, item, index) {
					if (wrapInitialAccumulator) {
						wrapInitialAccumulator = false;
						acc = toWrapped(self, acc);
					}
					return fn.call(this, acc, toWrapped(self, item), index, self);
				};
			} else if (fn.length > 3) wrappedFn = function(acc, item, index) {
				return fn.call(this, acc, item, index, self);
			};
		}
		const result = arr[method](wrappedFn, ...args);
		return wrapInitialAccumulator ? toWrapped(self, result) : result;
	}
	function searchProxy(self, method, args) {
		const arr = /* @__PURE__ */ toRaw(self);
		track(arr, "iterate", ARRAY_ITERATE_KEY);
		const res = arr[method](...args);
		if ((res === -1 || res === false) && /* @__PURE__ */ isProxy(args[0])) {
			args[0] = /* @__PURE__ */ toRaw(args[0]);
			return arr[method](...args);
		}
		return res;
	}
	function noTracking(self, method, args = []) {
		pauseTracking();
		startBatch();
		const res = (/* @__PURE__ */ toRaw(self))[method].apply(self, args);
		endBatch();
		resetTracking();
		return res;
	}
	var isNonTrackableKeys = /* @__PURE__ */ makeMap(`__proto__,__v_isRef,__isVue`);
	var builtInSymbols = /* @__PURE__ */ new Set(/* @__PURE__ */ Object.getOwnPropertyNames(Symbol).filter((key) => key !== "arguments" && key !== "caller").map((key) => Symbol[key]).filter(isSymbol));
	function hasOwnProperty(key) {
		if (!isSymbol(key)) key = String(key);
		const obj = /* @__PURE__ */ toRaw(this);
		track(obj, "has", key);
		return obj.hasOwnProperty(key);
	}
	var BaseReactiveHandler = class {
		constructor(_isReadonly = false, _isShallow = false) {
			this._isReadonly = _isReadonly;
			this._isShallow = _isShallow;
		}
		get(target, key, receiver) {
			if (key === "__v_skip") return target["__v_skip"];
			const isReadonly2 = this._isReadonly, isShallow2 = this._isShallow;
			if (key === "__v_isReactive") return !isReadonly2;
			else if (key === "__v_isReadonly") return isReadonly2;
			else if (key === "__v_isShallow") return isShallow2;
			else if (key === "__v_raw") {
				if (receiver === (isReadonly2 ? isShallow2 ? shallowReadonlyMap : readonlyMap : isShallow2 ? shallowReactiveMap : reactiveMap).get(target) || Object.getPrototypeOf(target) === Object.getPrototypeOf(receiver)) return target;
				return;
			}
			const targetIsArray = isArray(target);
			if (!isReadonly2) {
				let fn;
				if (targetIsArray && (fn = arrayInstrumentations[key])) return fn;
				if (key === "hasOwnProperty") return hasOwnProperty;
			}
			const res = Reflect.get(target, key, /* @__PURE__ */ isRef(target) ? target : receiver);
			if (isSymbol(key) ? builtInSymbols.has(key) : isNonTrackableKeys(key)) return res;
			if (!isReadonly2) track(target, "get", key);
			if (isShallow2) return res;
			if (/* @__PURE__ */ isRef(res)) {
				const value = targetIsArray && isIntegerKey(key) ? res : res.value;
				return isReadonly2 && isObject(value) ? /* @__PURE__ */ readonly(value) : value;
			}
			if (isObject(res)) return isReadonly2 ? /* @__PURE__ */ readonly(res) : /* @__PURE__ */ reactive(res);
			return res;
		}
	};
	var MutableReactiveHandler = class extends BaseReactiveHandler {
		constructor(isShallow2 = false) {
			super(false, isShallow2);
		}
		set(target, key, value, receiver) {
			let oldValue = target[key];
			const isArrayWithIntegerKey = isArray(target) && isIntegerKey(key);
			if (!this._isShallow) {
				const isOldValueReadonly = /* @__PURE__ */ isReadonly(oldValue);
				if (!/* @__PURE__ */ isShallow(value) && !/* @__PURE__ */ isReadonly(value)) {
					oldValue = /* @__PURE__ */ toRaw(oldValue);
					value = /* @__PURE__ */ toRaw(value);
				}
				if (!isArrayWithIntegerKey && /* @__PURE__ */ isRef(oldValue) && !/* @__PURE__ */ isRef(value)) {
					if (isOldValueReadonly) return true;
					else {
						oldValue.value = value;
						return true;
					}
				}
			}
			const hadKey = isArrayWithIntegerKey ? Number(key) < target.length : hasOwn(target, key);
			const result = Reflect.set(target, key, value, /* @__PURE__ */ isRef(target) ? target : receiver);
			if (target === /* @__PURE__ */ toRaw(receiver) && result) {
				if (!hadKey) trigger(target, "add", key, value);
				else if (hasChanged(value, oldValue)) trigger(target, "set", key, value, oldValue);
			}
			return result;
		}
		deleteProperty(target, key) {
			const hadKey = hasOwn(target, key);
			const oldValue = target[key];
			const result = Reflect.deleteProperty(target, key);
			if (result && hadKey) trigger(target, "delete", key, void 0, oldValue);
			return result;
		}
		has(target, key) {
			const result = Reflect.has(target, key);
			if (!isSymbol(key) || !builtInSymbols.has(key)) track(target, "has", key);
			return result;
		}
		ownKeys(target) {
			track(target, "iterate", isArray(target) ? "length" : ITERATE_KEY);
			return Reflect.ownKeys(target);
		}
	};
	var ReadonlyReactiveHandler = class extends BaseReactiveHandler {
		constructor(isShallow2 = false) {
			super(true, isShallow2);
		}
		set(target, key) {
			return true;
		}
		deleteProperty(target, key) {
			return true;
		}
	};
	var mutableHandlers = /* @__PURE__ */ new MutableReactiveHandler();
	var readonlyHandlers = /* @__PURE__ */ new ReadonlyReactiveHandler();
	var shallowReactiveHandlers = /* @__PURE__ */ new MutableReactiveHandler(true);
	var toShallow = (value) => value;
	var getProto = (v) => Reflect.getPrototypeOf(v);
	function createIterableMethod(method, isReadonly2, isShallow2) {
		return function(...args) {
			const target = this["__v_raw"];
			const rawTarget = /* @__PURE__ */ toRaw(target);
			const targetIsMap = isMap(rawTarget);
			const isPair = method === "entries" || method === Symbol.iterator && targetIsMap;
			const isKeyOnly = method === "keys" && targetIsMap;
			const innerIterator = target[method](...args);
			const wrap = isShallow2 ? toShallow : isReadonly2 ? toReadonly : toReactive;
			!isReadonly2 && track(rawTarget, "iterate", isKeyOnly ? MAP_KEY_ITERATE_KEY : ITERATE_KEY);
			return extend(Object.create(innerIterator), { next() {
				const { value, done } = innerIterator.next();
				return done ? {
					value,
					done
				} : {
					value: isPair ? [wrap(value[0]), wrap(value[1])] : wrap(value),
					done
				};
			} });
		};
	}
	function createReadonlyMethod(type) {
		return function(...args) {
			return type === "delete" ? false : type === "clear" ? void 0 : this;
		};
	}
	function createInstrumentations(readonly, shallow) {
		const instrumentations = {
			get(key) {
				const target = this["__v_raw"];
				const rawTarget = /* @__PURE__ */ toRaw(target);
				const rawKey = /* @__PURE__ */ toRaw(key);
				if (!readonly) {
					if (hasChanged(key, rawKey)) track(rawTarget, "get", key);
					track(rawTarget, "get", rawKey);
				}
				const { has } = getProto(rawTarget);
				const wrap = shallow ? toShallow : readonly ? toReadonly : toReactive;
				if (has.call(rawTarget, key)) return wrap(target.get(key));
				else if (has.call(rawTarget, rawKey)) return wrap(target.get(rawKey));
				else if (target !== rawTarget) target.get(key);
			},
			get size() {
				const target = this["__v_raw"];
				!readonly && track(/* @__PURE__ */ toRaw(target), "iterate", ITERATE_KEY);
				return target.size;
			},
			has(key) {
				const target = this["__v_raw"];
				const rawTarget = /* @__PURE__ */ toRaw(target);
				const rawKey = /* @__PURE__ */ toRaw(key);
				if (!readonly) {
					if (hasChanged(key, rawKey)) track(rawTarget, "has", key);
					track(rawTarget, "has", rawKey);
				}
				return key === rawKey ? target.has(key) : target.has(key) || target.has(rawKey);
			},
			forEach(callback, thisArg) {
				const observed = this;
				const target = observed["__v_raw"];
				const rawTarget = /* @__PURE__ */ toRaw(target);
				const wrap = shallow ? toShallow : readonly ? toReadonly : toReactive;
				!readonly && track(rawTarget, "iterate", ITERATE_KEY);
				return target.forEach((value, key) => {
					return callback.call(thisArg, wrap(value), wrap(key), observed);
				});
			}
		};
		extend(instrumentations, readonly ? {
			add: createReadonlyMethod("add"),
			set: createReadonlyMethod("set"),
			delete: createReadonlyMethod("delete"),
			clear: createReadonlyMethod("clear")
		} : {
			add(value) {
				const target = /* @__PURE__ */ toRaw(this);
				const proto = getProto(target);
				const rawValue = /* @__PURE__ */ toRaw(value);
				const valueToAdd = !shallow && !/* @__PURE__ */ isShallow(value) && !/* @__PURE__ */ isReadonly(value) ? rawValue : value;
				if (!(proto.has.call(target, valueToAdd) || hasChanged(value, valueToAdd) && proto.has.call(target, value) || hasChanged(rawValue, valueToAdd) && proto.has.call(target, rawValue))) {
					target.add(valueToAdd);
					trigger(target, "add", valueToAdd, valueToAdd);
				}
				return this;
			},
			set(key, value) {
				if (!shallow && !/* @__PURE__ */ isShallow(value) && !/* @__PURE__ */ isReadonly(value)) value = /* @__PURE__ */ toRaw(value);
				const target = /* @__PURE__ */ toRaw(this);
				const { has, get } = getProto(target);
				let hadKey = has.call(target, key);
				if (!hadKey) {
					key = /* @__PURE__ */ toRaw(key);
					hadKey = has.call(target, key);
				}
				const oldValue = get.call(target, key);
				target.set(key, value);
				if (!hadKey) trigger(target, "add", key, value);
				else if (hasChanged(value, oldValue)) trigger(target, "set", key, value, oldValue);
				return this;
			},
			delete(key) {
				const target = /* @__PURE__ */ toRaw(this);
				const { has, get } = getProto(target);
				let hadKey = has.call(target, key);
				if (!hadKey) {
					key = /* @__PURE__ */ toRaw(key);
					hadKey = has.call(target, key);
				}
				const oldValue = get ? get.call(target, key) : void 0;
				const result = target.delete(key);
				if (hadKey) trigger(target, "delete", key, void 0, oldValue);
				return result;
			},
			clear() {
				const target = /* @__PURE__ */ toRaw(this);
				const hadItems = target.size !== 0;
				const oldTarget = void 0;
				const result = target.clear();
				if (hadItems) trigger(target, "clear", void 0, void 0, oldTarget);
				return result;
			}
		});
		[
			"keys",
			"values",
			"entries",
			Symbol.iterator
		].forEach((method) => {
			instrumentations[method] = createIterableMethod(method, readonly, shallow);
		});
		return instrumentations;
	}
	function createInstrumentationGetter(isReadonly2, shallow) {
		const instrumentations = createInstrumentations(isReadonly2, shallow);
		return (target, key, receiver) => {
			if (key === "__v_isReactive") return !isReadonly2;
			else if (key === "__v_isReadonly") return isReadonly2;
			else if (key === "__v_isShallow") return shallow;
			else if (key === "__v_raw") return target;
			return Reflect.get(hasOwn(instrumentations, key) && key in target ? instrumentations : target, key, receiver);
		};
	}
	var mutableCollectionHandlers = { get: /* @__PURE__ */ createInstrumentationGetter(false, false) };
	var shallowCollectionHandlers = { get: /* @__PURE__ */ createInstrumentationGetter(false, true) };
	var readonlyCollectionHandlers = { get: /* @__PURE__ */ createInstrumentationGetter(true, false) };
	var reactiveMap = /* @__PURE__ */ new WeakMap();
	var shallowReactiveMap = /* @__PURE__ */ new WeakMap();
	var readonlyMap = /* @__PURE__ */ new WeakMap();
	var shallowReadonlyMap = /* @__PURE__ */ new WeakMap();
	function targetTypeMap(rawType) {
		switch (rawType) {
			case "Object":
			case "Array": return 1;
			case "Map":
			case "Set":
			case "WeakMap":
			case "WeakSet": return 2;
			default: return 0;
		}
	}
	// @__NO_SIDE_EFFECTS__
	function reactive(target) {
		if (/* @__PURE__ */ isReadonly(target)) return target;
		return createReactiveObject(target, false, mutableHandlers, mutableCollectionHandlers, reactiveMap);
	}
	// @__NO_SIDE_EFFECTS__
	function shallowReactive(target) {
		return createReactiveObject(target, false, shallowReactiveHandlers, shallowCollectionHandlers, shallowReactiveMap);
	}
	// @__NO_SIDE_EFFECTS__
	function readonly(target) {
		return createReactiveObject(target, true, readonlyHandlers, readonlyCollectionHandlers, readonlyMap);
	}
	function createReactiveObject(target, isReadonly2, baseHandlers, collectionHandlers, proxyMap) {
		if (!isObject(target)) return target;
		if (target["__v_raw"] && !(isReadonly2 && target["__v_isReactive"])) return target;
		if (target["__v_skip"] || !Object.isExtensible(target)) return target;
		const existingProxy = proxyMap.get(target);
		if (existingProxy) return existingProxy;
		const targetType = targetTypeMap(toRawType(target));
		if (targetType === 0) return target;
		const proxy = new Proxy(target, targetType === 2 ? collectionHandlers : baseHandlers);
		proxyMap.set(target, proxy);
		return proxy;
	}
	// @__NO_SIDE_EFFECTS__
	function isReactive(value) {
		if (/* @__PURE__ */ isReadonly(value)) return /* @__PURE__ */ isReactive(value["__v_raw"]);
		return !!(value && value["__v_isReactive"]);
	}
	// @__NO_SIDE_EFFECTS__
	function isReadonly(value) {
		return !!(value && value["__v_isReadonly"]);
	}
	// @__NO_SIDE_EFFECTS__
	function isShallow(value) {
		return !!(value && value["__v_isShallow"]);
	}
	// @__NO_SIDE_EFFECTS__
	function isProxy(value) {
		return value ? !!value["__v_raw"] : false;
	}
	// @__NO_SIDE_EFFECTS__
	function toRaw(observed) {
		const raw = observed && observed["__v_raw"];
		return raw ? /* @__PURE__ */ toRaw(raw) : observed;
	}
	function markRaw(value) {
		if (!hasOwn(value, "__v_skip") && Object.isExtensible(value)) def(value, "__v_skip", true);
		return value;
	}
	var toReactive = (value) => isObject(value) ? /* @__PURE__ */ reactive(value) : value;
	var toReadonly = (value) => isObject(value) ? /* @__PURE__ */ readonly(value) : value;
	// @__NO_SIDE_EFFECTS__
	function isRef(r) {
		return r ? r["__v_isRef"] === true : false;
	}
	// @__NO_SIDE_EFFECTS__
	function ref(value) {
		return createRef(value, false);
	}
	function createRef(rawValue, shallow) {
		if (/* @__PURE__ */ isRef(rawValue)) return rawValue;
		return new RefImpl(rawValue, shallow);
	}
	var RefImpl = class {
		constructor(value, isShallow2) {
			this.dep = new Dep();
			this["__v_isRef"] = true;
			this["__v_isShallow"] = false;
			this._rawValue = isShallow2 ? value : /* @__PURE__ */ toRaw(value);
			this._value = isShallow2 ? value : toReactive(value);
			this["__v_isShallow"] = isShallow2;
		}
		get value() {
			this.dep.track();
			return this._value;
		}
		set value(newValue) {
			const oldValue = this._rawValue;
			const useDirectValue = this["__v_isShallow"] || /* @__PURE__ */ isShallow(newValue) || /* @__PURE__ */ isReadonly(newValue);
			newValue = useDirectValue ? newValue : /* @__PURE__ */ toRaw(newValue);
			if (hasChanged(newValue, oldValue)) {
				this._rawValue = newValue;
				this._value = useDirectValue ? newValue : toReactive(newValue);
				this.dep.trigger();
			}
		}
	};
	function unref(ref2) {
		return /* @__PURE__ */ isRef(ref2) ? ref2.value : ref2;
	}
	var shallowUnwrapHandlers = {
		get: (target, key, receiver) => key === "__v_raw" ? target : unref(Reflect.get(target, key, receiver)),
		set: (target, key, value, receiver) => {
			const oldValue = target[key];
			if (/* @__PURE__ */ isRef(oldValue) && !/* @__PURE__ */ isRef(value)) {
				oldValue.value = value;
				return true;
			} else return Reflect.set(target, key, value, receiver);
		}
	};
	function proxyRefs(objectWithRefs) {
		return /* @__PURE__ */ isReactive(objectWithRefs) ? objectWithRefs : new Proxy(objectWithRefs, shallowUnwrapHandlers);
	}
	var CustomRefImpl = class {
		constructor(factory) {
			this["__v_isRef"] = true;
			this._value = void 0;
			const dep = this.dep = new Dep();
			const { get, set } = factory(dep.track.bind(dep), dep.trigger.bind(dep));
			this._get = get;
			this._set = set;
		}
		get value() {
			return this._value = this._get();
		}
		set value(newVal) {
			this._set(newVal);
		}
	};
	function customRef(factory) {
		return new CustomRefImpl(factory);
	}
	var ComputedRefImpl = class {
		constructor(fn, setter, isSSR) {
			this.fn = fn;
			this.setter = setter;
			/**
			* @internal
			*/
			this._value = void 0;
			/**
			* @internal
			*/
			this.dep = new Dep(this);
			/**
			* @internal
			*/
			this.__v_isRef = true;
			/**
			* @internal
			*/
			this.deps = void 0;
			/**
			* @internal
			*/
			this.depsTail = void 0;
			/**
			* @internal
			*/
			this.flags = 16;
			/**
			* @internal
			*/
			this.globalVersion = globalVersion - 1;
			/**
			* @internal
			*/
			this.next = void 0;
			this.effect = this;
			this["__v_isReadonly"] = !setter;
			this.isSSR = isSSR;
		}
		/**
		* @internal
		*/
		notify() {
			this.flags |= 16;
			if (!(this.flags & 8) && activeSub !== this) {
				batch(this, true);
				return true;
			}
		}
		get value() {
			const link = this.dep.track();
			refreshComputed(this);
			if (link) link.version = this.dep.version;
			return this._value;
		}
		set value(newValue) {
			if (this.setter) this.setter(newValue);
		}
	};
	// @__NO_SIDE_EFFECTS__
	function computed$1(getterOrOptions, debugOptions, isSSR = false) {
		let getter;
		let setter;
		if (isFunction(getterOrOptions)) getter = getterOrOptions;
		else {
			getter = getterOrOptions.get;
			setter = getterOrOptions.set;
		}
		return new ComputedRefImpl(getter, setter, isSSR);
	}
	var INITIAL_WATCHER_VALUE = {};
	var cleanupMap = /* @__PURE__ */ new WeakMap();
	var activeWatcher = void 0;
	function onWatcherCleanup(cleanupFn, failSilently = false, owner = activeWatcher) {
		if (owner) {
			let cleanups = cleanupMap.get(owner);
			if (!cleanups) cleanupMap.set(owner, cleanups = []);
			cleanups.push(cleanupFn);
		}
	}
	function watch$1(source, cb, options = EMPTY_OBJ) {
		const { immediate, deep, once, scheduler, augmentJob, call } = options;
		const reactiveGetter = (source2) => {
			if (deep) return source2;
			if (/* @__PURE__ */ isShallow(source2) || deep === false || deep === 0) return traverse(source2, 1);
			return traverse(source2);
		};
		let effect;
		let getter;
		let cleanup;
		let boundCleanup;
		let forceTrigger = false;
		let isMultiSource = false;
		if (/* @__PURE__ */ isRef(source)) {
			getter = () => source.value;
			forceTrigger = /* @__PURE__ */ isShallow(source);
		} else if (/* @__PURE__ */ isReactive(source)) {
			getter = () => reactiveGetter(source);
			forceTrigger = true;
		} else if (isArray(source)) {
			isMultiSource = true;
			forceTrigger = source.some((s) => /* @__PURE__ */ isReactive(s) || /* @__PURE__ */ isShallow(s));
			getter = () => source.map((s) => {
				if (/* @__PURE__ */ isRef(s)) return s.value;
				else if (/* @__PURE__ */ isReactive(s)) return reactiveGetter(s);
				else if (isFunction(s)) return call ? call(s, 2) : s();
			});
		} else if (isFunction(source)) {
			if (cb) getter = call ? () => call(source, 2) : source;
			else getter = () => {
				if (cleanup) {
					pauseTracking();
					try {
						cleanup();
					} finally {
						resetTracking();
					}
				}
				const currentEffect = activeWatcher;
				activeWatcher = effect;
				try {
					return call ? call(source, 3, [boundCleanup]) : source(boundCleanup);
				} finally {
					activeWatcher = currentEffect;
				}
			};
		} else getter = NOOP;
		if (cb && deep) {
			const baseGetter = getter;
			const depth = deep === true ? Infinity : deep;
			getter = () => traverse(baseGetter(), depth);
		}
		const scope = getCurrentScope();
		const watchHandle = () => {
			effect.stop();
			if (scope && scope.active) remove(scope.effects, effect);
		};
		if (once && cb) {
			const _cb = cb;
			cb = (...args) => {
				try {
					return _cb(...args);
				} finally {
					watchHandle();
				}
			};
		}
		let oldValue = isMultiSource ? new Array(source.length).fill(INITIAL_WATCHER_VALUE) : INITIAL_WATCHER_VALUE;
		const job = (immediateFirstRun) => {
			if (!(effect.flags & 1) || !effect.dirty && !immediateFirstRun) return;
			if (cb) {
				const newValue = effect.run();
				if (immediateFirstRun || deep || forceTrigger || (isMultiSource ? newValue.some((v, i) => hasChanged(v, oldValue[i])) : hasChanged(newValue, oldValue))) {
					const currentWatcher = activeWatcher;
					pauseTracking();
					try {
						if (cleanup) cleanup();
						activeWatcher = effect;
						const args = [
							newValue,
							oldValue === INITIAL_WATCHER_VALUE ? void 0 : isMultiSource && oldValue[0] === INITIAL_WATCHER_VALUE ? [] : oldValue,
							boundCleanup
						];
						oldValue = newValue;
						call ? call(cb, 3, args) : cb(...args);
					} finally {
						activeWatcher = currentWatcher;
						resetTracking();
					}
				}
			} else effect.run();
		};
		if (augmentJob) augmentJob(job);
		effect = new ReactiveEffect(getter);
		effect.scheduler = scheduler ? () => scheduler(job, false) : job;
		boundCleanup = (fn) => onWatcherCleanup(fn, false, effect);
		cleanup = effect.onStop = () => {
			const cleanups = cleanupMap.get(effect);
			if (cleanups) {
				if (call) call(cleanups, 4);
				else for (const cleanup2 of cleanups) cleanup2();
				cleanupMap.delete(effect);
			}
		};
		if (cb) {
			if (immediate) job(true);
			else oldValue = effect.run();
		} else if (scheduler) scheduler(job.bind(null, true), true);
		else effect.run();
		watchHandle.pause = effect.pause.bind(effect);
		watchHandle.resume = effect.resume.bind(effect);
		watchHandle.stop = watchHandle;
		return watchHandle;
	}
	function traverse(value, depth = Infinity, seen) {
		if (depth <= 0 || !isObject(value) || value["__v_skip"]) return value;
		seen = seen || /* @__PURE__ */ new Map();
		if ((seen.get(value) || 0) >= depth) return value;
		seen.set(value, depth);
		depth--;
		if (/* @__PURE__ */ isRef(value)) traverse(value.value, depth, seen);
		else if (isArray(value)) for (let i = 0; i < value.length; i++) traverse(value[i], depth, seen);
		else if (isSet(value) || isMap(value)) value.forEach((v) => {
			traverse(v, depth, seen);
		});
		else if (isPlainObject(value)) {
			for (const key in value) traverse(value[key], depth, seen);
			for (const key of Object.getOwnPropertySymbols(value)) if (Object.prototype.propertyIsEnumerable.call(value, key)) traverse(value[key], depth, seen);
		}
		return value;
	}
	// ../../上位机开发/python/普通版/frontend/node_modules/@vue/runtime-core/dist/runtime-core.esm-bundler.js
	/**
	* @vue/runtime-core v3.5.46
	* (c) 2018-present Yuxi (Evan) You and Vue contributors
	* @license MIT
	**/
	function callWithErrorHandling(fn, instance, type, args) {
		try {
			return args ? fn(...args) : fn();
		} catch (err) {
			handleError(err, instance, type);
		}
	}
	function callWithAsyncErrorHandling(fn, instance, type, args) {
		if (isFunction(fn)) {
			const res = callWithErrorHandling(fn, instance, type, args);
			if (res && isPromise(res)) res.catch((err) => {
				handleError(err, instance, type, void 0, true);
			});
			return res;
		}
		if (isArray(fn)) {
			const values = [];
			for (let i = 0; i < fn.length; i++) values.push(callWithAsyncErrorHandling(fn[i], instance, type, args));
			return values;
		}
	}
	function handleError(err, instance, type, throwInDev = true, isAsyncError = false) {
		const contextVNode = instance ? instance.vnode : null;
		const { errorHandler, throwUnhandledErrorInProduction } = instance && instance.appContext.config || EMPTY_OBJ;
		if (instance) {
			let cur = instance.parent;
			const exposedInstance = instance.proxy;
			const errorInfo = `https://vuejs.org/error-reference/#runtime-${type}`;
			while (cur) {
				const errorCapturedHooks = cur.ec;
				if (errorCapturedHooks && !cur.isUnmounted && (!isAsyncError || cur.scope.active)) {
					for (let i = 0; i < errorCapturedHooks.length; i++) if (errorCapturedHooks[i](err, exposedInstance, errorInfo) === false) return;
				}
				cur = cur.parent;
			}
			if (errorHandler) {
				pauseTracking();
				callWithErrorHandling(errorHandler, null, 10, [
					err,
					exposedInstance,
					errorInfo
				]);
				resetTracking();
				return;
			}
		}
		logError(err, type, contextVNode, throwInDev, throwUnhandledErrorInProduction);
	}
	function logError(err, type, contextVNode, throwInDev = true, throwInProd = false) {
		if (throwInProd) throw err;
		else console.error(err);
	}
	var queue = [];
	var flushIndex = -1;
	var pendingPostFlushCbs = [];
	var activePostFlushCbs = null;
	var postFlushIndex = 0;
	var resolvedPromise = /* @__PURE__ */ Promise.resolve();
	var currentFlushPromise = null;
	function nextTick(fn) {
		const p = currentFlushPromise || resolvedPromise;
		return fn ? p.then(this ? fn.bind(this) : fn) : p;
	}
	function findInsertionIndex(id) {
		let start = flushIndex + 1;
		let end = queue.length;
		while (start < end) {
			const middle = start + end >>> 1;
			const middleJob = queue[middle];
			const middleJobId = getId(middleJob);
			if (middleJobId < id || middleJobId === id && middleJob.flags & 2) start = middle + 1;
			else end = middle;
		}
		return start;
	}
	function queueJob(job) {
		if (!(job.flags & 1)) {
			const jobId = getId(job);
			const lastJob = queue[queue.length - 1];
			if (!lastJob || !(job.flags & 2) && jobId >= getId(lastJob)) queue.push(job);
			else queue.splice(findInsertionIndex(jobId), 0, job);
			job.flags |= 1;
			queueFlush();
		}
	}
	function queueFlush() {
		if (!currentFlushPromise) currentFlushPromise = resolvedPromise.then(flushJobs);
	}
	function queuePostFlushCb(cb) {
		if (!isArray(cb)) {
			if (activePostFlushCbs && cb.id === -1) activePostFlushCbs.splice(postFlushIndex + 1, 0, cb);
			else if (!(cb.flags & 1)) {
				pendingPostFlushCbs.push(cb);
				cb.flags |= 1;
			}
		} else for (let i = 0; i < cb.length; i++) pendingPostFlushCbs.push(cb[i]);
		queueFlush();
	}
	function flushPreFlushCbs(instance, minUid, seen, i = flushIndex + 1) {
		for (; i < queue.length; i++) {
			const cb = queue[i];
			if (cb && cb.flags & 2) {
				if (instance && cb.id !== instance.uid || minUid !== void 0 && !(cb.id >= minUid)) continue;
				queue.splice(i, 1);
				i = instance ? i - 1 : flushIndex;
				if (cb.flags & 4) cb.flags &= -2;
				cb();
				if (!(cb.flags & 4)) cb.flags &= -2;
			}
		}
	}
	function flushPostFlushCbs(seen, skip, minUid = 0) {
		if (pendingPostFlushCbs.length) {
			let cbs = pendingPostFlushCbs;
			let kept = 0;
			if (skip) {
				cbs = [];
				for (let i = 0; i < pendingPostFlushCbs.length; i++) {
					const cb = pendingPostFlushCbs[i];
					if (cb.i !== void 0 ? !cb.i || cb.i.uid < minUid : skip.has(cb)) pendingPostFlushCbs[kept++] = cb;
					else cbs.push(cb);
				}
			}
			const deduped = [...new Set(cbs)].sort((a, b) => getId(a) - getId(b));
			pendingPostFlushCbs.length = kept;
			if (activePostFlushCbs) {
				for (let i = 0; i < deduped.length; i++) activePostFlushCbs.push(deduped[i]);
				return;
			}
			activePostFlushCbs = deduped;
			for (postFlushIndex = 0; postFlushIndex < activePostFlushCbs.length; postFlushIndex++) {
				const cb = activePostFlushCbs[postFlushIndex];
				if (cb.flags & 4) cb.flags &= -2;
				if (!(cb.flags & 8)) cb();
				cb.flags &= -2;
			}
			activePostFlushCbs = null;
			postFlushIndex = 0;
		}
	}
	var isFlushing = false;
	function flushOnAppMount(fn, minUid) {
		if (isFlushing) {
			fn();
			return;
		}
		const queued = minUid === void 0 ? void 0 : new Set(pendingPostFlushCbs);
		fn();
		isFlushing = true;
		try {
			flushPreFlushCbs(void 0, minUid);
			flushPostFlushCbs(void 0, queued, minUid);
		} finally {
			isFlushing = false;
		}
	}
	var getId = (job) => job.id == null ? job.flags & 2 ? -1 : Infinity : job.id;
	function flushJobs(seen) {
		try {
			for (flushIndex = 0; flushIndex < queue.length; flushIndex++) {
				const job = queue[flushIndex];
				if (job && !(job.flags & 8)) {
					if (job.flags & 4) job.flags &= -2;
					callWithErrorHandling(job, job.i, job.i ? 15 : 14);
					if (!(job.flags & 4)) job.flags &= -2;
				}
			}
		} finally {
			for (; flushIndex < queue.length; flushIndex++) {
				const job = queue[flushIndex];
				if (job) job.flags &= -2;
			}
			flushIndex = -1;
			queue.length = 0;
			flushPostFlushCbs(seen);
			currentFlushPromise = null;
			if (queue.length || pendingPostFlushCbs.length) flushJobs(seen);
		}
	}
	var currentRenderingInstance = null;
	var currentScopeId = null;
	function setCurrentRenderingInstance(instance) {
		const prev = currentRenderingInstance;
		currentRenderingInstance = instance;
		currentScopeId = instance && instance.type.__scopeId || null;
		return prev;
	}
	function withCtx(fn, ctx = currentRenderingInstance, isNonScopedSlot) {
		if (!ctx) return fn;
		if (fn._n) return fn;
		const renderFnWithContext = (...args) => {
			if (renderFnWithContext._d) setBlockTracking(-1);
			const prevInstance = setCurrentRenderingInstance(ctx);
			const prevStackSize = blockStack.length;
			let res;
			try {
				res = fn(...args);
			} finally {
				for (let i = blockStack.length; i > prevStackSize; i--) closeBlock();
				setCurrentRenderingInstance(prevInstance);
				if (renderFnWithContext._d) setBlockTracking(1);
			}
			return res;
		};
		renderFnWithContext._n = true;
		renderFnWithContext._c = true;
		renderFnWithContext._d = true;
		return renderFnWithContext;
	}
	function withDirectives(vnode, directives) {
		if (currentRenderingInstance === null) return vnode;
		const instance = getComponentPublicInstance(currentRenderingInstance);
		const bindings = vnode.dirs || (vnode.dirs = []);
		for (let i = 0; i < directives.length; i++) {
			let [dir, value, arg, modifiers = EMPTY_OBJ] = directives[i];
			if (dir) {
				if (isFunction(dir)) dir = {
					mounted: dir,
					updated: dir
				};
				if (dir.deep) traverse(value);
				bindings.push({
					dir,
					instance,
					value,
					oldValue: void 0,
					arg,
					modifiers
				});
			}
		}
		return vnode;
	}
	function invokeDirectiveHook(vnode, prevVNode, instance, name) {
		let hookVNode = vnode;
		if (name === "beforeMount") vnode._mount = vnode;
		else if (name === "beforeUpdate") {
			const mount = prevVNode && prevVNode._mount;
			if (mount) {
				mount._latest = vnode;
				vnode._mount = mount;
			}
		} else if (name === "mounted") {
			const latest = vnode._latest;
			vnode._mount = vnode._latest = void 0;
			if (latest) {
				hookVNode = latest;
				latest._mount = void 0;
			}
		}
		const bindings = hookVNode.dirs;
		const oldBindings = prevVNode && prevVNode.dirs;
		for (let i = 0; i < bindings.length; i++) {
			let binding = bindings[i];
			if (oldBindings) binding.oldValue = oldBindings[i].value;
			else if (name === "mounted" && binding.oldValue !== void 0) binding = extend({}, binding, { oldValue: void 0 });
			let hook = binding.dir[name];
			if (hook) {
				pauseTracking();
				callWithAsyncErrorHandling(hook, instance, 8, [
					vnode.el,
					binding,
					hookVNode,
					prevVNode
				]);
				resetTracking();
			}
		}
	}
	function provide(key, value) {
		if (currentInstance) {
			let provides = currentInstance.provides;
			const parentProvides = currentInstance.parent && currentInstance.parent.provides;
			if (parentProvides === provides) provides = currentInstance.provides = Object.create(parentProvides);
			provides[key] = value;
		}
	}
	function inject(key, defaultValue, treatDefaultAsFactory = false) {
		const instance = getCurrentInstance();
		if (instance || currentApp) {
			let provides = currentApp ? currentApp._context.provides : instance ? instance.parent == null || instance.ce ? instance.vnode.appContext && instance.vnode.appContext.provides : instance.parent.provides : void 0;
			if (provides && key in provides) return provides[key];
			else if (arguments.length > 1) return treatDefaultAsFactory && isFunction(defaultValue) ? defaultValue.call(instance && instance.proxy) : defaultValue;
		}
	}
	var ssrContextKey = /* @__PURE__ */ Symbol.for("v-scx");
	var useSSRContext = () => {
		{
			const ctx = inject(ssrContextKey);
			if (!ctx) {}
			return ctx;
		}
	};
	function watchSyncEffect(effect, options) {
		return doWatch(effect, null, { flush: "sync" });
	}
	function watch(source, cb, options) {
		return doWatch(source, cb, options);
	}
	function doWatch(source, cb, options = EMPTY_OBJ) {
		const { immediate, deep, flush, once } = options;
		const baseWatchOptions = extend({}, options);
		const runsImmediately = cb && immediate || !cb && flush !== "post";
		let ssrCleanup;
		if (isInSSRComponentSetup) {
			if (flush === "sync") {
				const ctx = useSSRContext();
				ssrCleanup = ctx.__watcherHandles || (ctx.__watcherHandles = []);
			} else if (!runsImmediately) {
				const watchStopHandle = () => {};
				watchStopHandle.stop = NOOP;
				watchStopHandle.resume = NOOP;
				watchStopHandle.pause = NOOP;
				return watchStopHandle;
			}
		}
		const instance = currentInstance;
		baseWatchOptions.call = (fn, type, args) => callWithAsyncErrorHandling(fn, instance, type, args);
		let isPre = false;
		if (flush === "post") baseWatchOptions.scheduler = (job) => {
			job.i = instance;
			queuePostRenderEffect(job, instance && instance.suspense);
		};
		else if (flush !== "sync") {
			isPre = true;
			baseWatchOptions.scheduler = (job, isFirstRun) => {
				if (isFirstRun) job();
				else queueJob(job);
			};
		}
		baseWatchOptions.augmentJob = (job) => {
			if (cb) job.flags |= 4;
			if (isPre) {
				job.flags |= 2;
				if (instance) {
					job.id = instance.uid;
					job.i = instance;
				}
			}
		};
		const watchHandle = watch$1(source, cb, baseWatchOptions);
		if (isInSSRComponentSetup) {
			if (ssrCleanup) ssrCleanup.push(watchHandle);
			else if (runsImmediately) watchHandle();
		}
		return watchHandle;
	}
	function instanceWatch(source, value, options) {
		const publicThis = this.proxy;
		const getter = isString(source) ? source.includes(".") ? createPathGetter(publicThis, source) : () => publicThis[source] : source.bind(publicThis, publicThis);
		let cb;
		if (isFunction(value)) cb = value;
		else {
			cb = value.handler;
			options = value;
		}
		const reset = setCurrentInstance(this);
		const res = doWatch(getter, cb.bind(publicThis), options);
		reset();
		return res;
	}
	function createPathGetter(ctx, path) {
		const segments = path.split(".");
		return () => {
			let cur = ctx;
			for (let i = 0; i < segments.length && cur; i++) cur = cur[segments[i]];
			return cur;
		};
	}
	var TeleportEndKey = /* @__PURE__ */ Symbol("_vte");
	var isTeleport = (type) => type.__isTeleport;
	var leaveCbKey = /* @__PURE__ */ Symbol("_leaveCb");
	function findNonCommentChild(children) {
		let child = children[0];
		if (children.length > 1) {
			for (const c of children) if (c.type !== Comment) {
				child = c;
				break;
			}
		}
		return child;
	}
	function getInnerChild$1(vnode) {
		if (!isKeepAlive(vnode)) {
			if (isTeleport(vnode.type) && vnode.children) return findNonCommentChild(vnode.children);
			return vnode;
		}
		if (vnode.component) return vnode.component.subTree;
		const { shapeFlag, children } = vnode;
		if (children) {
			if (shapeFlag & 16) return children[0];
			if (shapeFlag & 32 && isFunction(children.default)) return children.default();
		}
	}
	function setTransitionHooks(vnode, hooks) {
		if (vnode.shapeFlag & 6 && vnode.component) {
			vnode.transition = hooks;
			const subTree = vnode.component.subTree;
			setTransitionHooks(isTeleport(subTree.type) ? getInnerChild$1(subTree) || subTree : subTree, hooks);
		} else if (vnode.shapeFlag & 128) {
			const suspense = vnode.suspense;
			if (suspense) {
				const branch = suspense.isHydrating ? suspense.pendingBranch : suspense.activeBranch;
				if (branch) setTransitionHooks(branch, hooks.clone(branch));
			} else {
				vnode.ssContent.transition = hooks.clone(vnode.ssContent);
				vnode.ssFallback.transition = hooks.clone(vnode.ssFallback);
			}
		} else {
			vnode.transition = hooks;
			if (vnode.type === Fragment && isArray(vnode.children)) {
				const child = filterSingleRoot(vnode.children, false);
				if (child) setTransitionHooks(child, hooks);
			}
		}
	}
	function getTransitionRoot(vnode) {
		if (vnode.component) return getTransitionRoot(vnode.component.subTree);
		if (vnode.type === Fragment) {
			const child = isArray(vnode.children) && filterSingleRoot(vnode.children, false);
			return child ? getTransitionRoot(child) : void 0;
		}
		if (vnode.type !== Comment) return vnode;
	}
	// @__NO_SIDE_EFFECTS__
	function defineComponent(options, extraOptions) {
		return isFunction(options) ? /* @__PURE__ */ (() => extend({ name: options.name }, extraOptions, { setup: options }))() : options;
	}
	function markAsyncBoundary(instance) {
		instance.ids = [
			instance.ids[0] + instance.ids[2]++ + "-",
			0,
			0
		];
	}
	function isTemplateRefKey(refs, key) {
		let desc;
		return !!((desc = Object.getOwnPropertyDescriptor(refs, key)) && !desc.configurable);
	}
	var pendingSetRefMap = /* @__PURE__ */ new WeakMap();
	function setRef(rawRef, oldRawRef, parentSuspense, vnode, isUnmount = false) {
		if (isArray(rawRef)) {
			rawRef.forEach((r, i) => setRef(r, oldRawRef && (isArray(oldRawRef) ? oldRawRef[i] : oldRawRef), parentSuspense, vnode, isUnmount));
			return;
		}
		if (isAsyncWrapper(vnode) && !isUnmount) {
			if (vnode.shapeFlag & 512 && vnode.type.__asyncResolved && vnode.component.subTree.component) setRef(rawRef, oldRawRef, parentSuspense, vnode.component.subTree);
			return;
		}
		const refValue = vnode.shapeFlag & 4 ? getComponentPublicInstance(vnode.component) : vnode.el;
		const value = isUnmount ? null : refValue;
		const { i: owner, r: ref } = rawRef;
		const oldRef = oldRawRef && oldRawRef.r;
		const refs = owner.refs === EMPTY_OBJ ? owner.refs = {} : owner.refs;
		const setupState = owner.setupState;
		const rawSetupState = /* @__PURE__ */ toRaw(setupState);
		const canSetSetupRef = setupState === EMPTY_OBJ ? NO : (key) => {
			if (isTemplateRefKey(refs, key)) return false;
			return hasOwn(rawSetupState, key);
		};
		const canSetRef = (ref2, key) => {
			if (key && isTemplateRefKey(refs, key)) return false;
			return true;
		};
		if (oldRef != null && oldRef !== ref) {
			invalidatePendingSetRef(oldRawRef);
			if (isString(oldRef)) {
				refs[oldRef] = null;
				if (canSetSetupRef(oldRef)) setupState[oldRef] = null;
			} else if (/* @__PURE__ */ isRef(oldRef)) {
				const oldRawRefAtom = oldRawRef;
				if (canSetRef(oldRef, oldRawRefAtom.k)) oldRef.value = null;
				if (oldRawRefAtom.k) refs[oldRawRefAtom.k] = null;
			}
		}
		if (isFunction(ref)) callWithErrorHandling(ref, owner, 12, [value, refs]);
		else {
			const _isString = isString(ref);
			const _isRef = /* @__PURE__ */ isRef(ref);
			if (_isString || _isRef) {
				const doSet = () => {
					if (rawRef.f) {
						const existing = _isString ? canSetSetupRef(ref) ? setupState[ref] : refs[ref] : canSetRef(ref) || !rawRef.k ? ref.value : refs[rawRef.k];
						if (isUnmount) isArray(existing) && remove(existing, refValue);
						else if (!isArray(existing)) {
							if (_isString) {
								refs[ref] = [refValue];
								if (canSetSetupRef(ref)) setupState[ref] = refs[ref];
							} else {
								const newVal = [refValue];
								if (canSetRef(ref, rawRef.k)) ref.value = newVal;
								if (rawRef.k) refs[rawRef.k] = newVal;
							}
						} else if (!existing.includes(refValue)) existing.push(refValue);
					} else if (_isString) {
						refs[ref] = value;
						if (canSetSetupRef(ref)) setupState[ref] = value;
					} else if (_isRef) {
						if (canSetRef(ref, rawRef.k)) ref.value = value;
						if (rawRef.k) refs[rawRef.k] = value;
					}
				};
				if (value) {
					const job = () => {
						doSet();
						pendingSetRefMap.delete(rawRef);
					};
					job.id = -1;
					pendingSetRefMap.set(rawRef, job);
					queuePostRenderEffect(job, parentSuspense);
				} else {
					invalidatePendingSetRef(rawRef);
					doSet();
				}
			}
		}
	}
	function invalidatePendingSetRef(rawRef) {
		const pendingSetRef = pendingSetRefMap.get(rawRef);
		if (pendingSetRef) {
			pendingSetRef.flags |= 8;
			pendingSetRefMap.delete(rawRef);
		}
	}
	getGlobalThis().requestIdleCallback;
	getGlobalThis().cancelIdleCallback;
	var isAsyncWrapper = (i) => !!i.type.__asyncLoader;
	var isKeepAlive = (vnode) => vnode.type.__isKeepAlive;
	var KeepAlive = {
		name: `KeepAlive`,
		__isKeepAlive: true,
		props: {
			include: [
				String,
				RegExp,
				Array
			],
			exclude: [
				String,
				RegExp,
				Array
			],
			max: [String, Number]
		},
		setup(props, { slots }) {
			const instance = getCurrentInstance();
			const sharedContext = instance.ctx;
			if (!sharedContext.renderer) return () => {
				const children = slots.default && slots.default();
				return children && children.length === 1 ? children[0] : children;
			};
			const cache = /* @__PURE__ */ new Map();
			const keys = /* @__PURE__ */ new Set();
			let current = null;
			const parentSuspense = instance.suspense;
			const { renderer: { p: patch, m: move, um: _unmount, o: { createElement } } } = sharedContext;
			const storageContainer = createElement("div");
			sharedContext.activate = (vnode, container, anchor, namespace, optimized) => {
				const instance2 = vnode.component;
				move(vnode, container, anchor, 0, parentSuspense);
				patch(instance2.vnode, vnode, container, anchor, instance2, parentSuspense, namespace, vnode.slotScopeIds, optimized);
				queuePostRenderEffect(() => {
					instance2.isDeactivated = false;
					if (instance2.a) invokeArrayFns(instance2.a);
					const vnodeHook = vnode.props && vnode.props.onVnodeMounted;
					if (vnodeHook) invokeVNodeHook(vnodeHook, instance2.parent, vnode);
				}, parentSuspense);
			};
			sharedContext.deactivate = (vnode) => {
				const cached = cache.get(vnode.key == null ? vnode.type : vnode.key);
				if (!cached || cached.component !== vnode.component) return false;
				const instance2 = vnode.component;
				invalidateMount(instance2.m);
				invalidateMount(instance2.a);
				move(vnode, storageContainer, null, 1, parentSuspense);
				queuePostRenderEffect(() => {
					if (instance2.da) invokeArrayFns(instance2.da);
					const vnodeHook = vnode.props && vnode.props.onVnodeUnmounted;
					if (vnodeHook) invokeVNodeHook(vnodeHook, instance2.parent, vnode);
					instance2.isDeactivated = true;
				}, parentSuspense);
				return true;
			};
			function unmount(vnode) {
				resetShapeFlag(vnode);
				_unmount(vnode, instance, parentSuspense, true);
			}
			function pruneCache(filter) {
				cache.forEach((vnode, key) => {
					const name = getComponentName(isAsyncWrapper(vnode) ? vnode.type.__asyncResolved || {} : vnode.type);
					if (name && !filter(name)) pruneCacheEntry(key);
				});
			}
			function pruneCacheEntry(key) {
				const cached = cache.get(key);
				if (cached && (!current || !isSameVNodeType(cached, current))) unmount(cached);
				else if (current) {
					resetShapeFlag(current);
					if (cached) resetShapeFlag(cached);
				}
				cache.delete(key);
				keys.delete(key);
			}
			watch(() => [props.include, props.exclude], ([include, exclude]) => {
				include && pruneCache((name) => matches(include, name));
				exclude && pruneCache((name) => !matches(exclude, name));
			}, {
				flush: "post",
				deep: true
			});
			let pendingCacheKey = null;
			const cacheSubtree = () => {
				if (pendingCacheKey != null) {
					if (isSuspense(instance.subTree.type)) {
						const cacheInnerChild = () => {
							const vnode = getInnerChild(instance.subTree);
							if (vnode.component) cache.set(pendingCacheKey, vnode);
						};
						if (instance.subTree.suspense.pendingBranch) queuePostRenderEffect(cacheInnerChild, instance.subTree.suspense);
						else cacheInnerChild();
					} else cache.set(pendingCacheKey, getInnerChild(instance.subTree));
				}
			};
			onMounted(cacheSubtree);
			onUpdated(cacheSubtree);
			onBeforeUnmount(() => {
				cache.forEach((cached) => {
					const { subTree, suspense } = instance;
					const vnode = getInnerChild(subTree);
					if (cached.type === vnode.type && cached.key === vnode.key) {
						resetShapeFlag(vnode);
						const da = vnode.component.da;
						da && queuePostRenderEffect(da, suspense);
						return;
					}
					unmount(cached);
				});
			});
			return () => {
				pendingCacheKey = null;
				if (!slots.default) return current = null;
				const children = slots.default();
				const rawVNode = children[0];
				if (children.length > 1) {
					current = null;
					return children;
				} else if (!isVNode(rawVNode) || !(rawVNode.shapeFlag & 4) && !(rawVNode.shapeFlag & 128)) {
					current = null;
					return rawVNode;
				}
				let vnode = getInnerChild(rawVNode);
				if (vnode.type === Comment) {
					current = null;
					return vnode;
				}
				const comp = vnode.type;
				const name = getComponentName(isAsyncWrapper(vnode) ? vnode.type.__asyncResolved || {} : comp);
				const { include, exclude, max } = props;
				if (include && (!name || !matches(include, name)) || exclude && name && matches(exclude, name)) {
					vnode.shapeFlag &= -257;
					current = vnode;
					return rawVNode;
				}
				const key = vnode.key == null ? comp : vnode.key;
				const cachedVNode = cache.get(key);
				if (vnode.el) {
					vnode = cloneVNode(vnode);
					if (rawVNode.shapeFlag & 128) rawVNode.ssContent = vnode;
				}
				pendingCacheKey = key;
				if (cachedVNode) {
					vnode.el = cachedVNode.el;
					vnode.component = cachedVNode.component;
					if (vnode.transition) setTransitionHooks(vnode, vnode.transition);
					vnode.shapeFlag |= 512;
					keys.delete(key);
					keys.add(key);
				} else {
					keys.add(key);
					if (max && keys.size > parseInt(max, 10)) pruneCacheEntry(keys.values().next().value);
				}
				vnode.shapeFlag |= 256;
				current = vnode;
				return isSuspense(rawVNode.type) ? rawVNode : vnode;
			};
		}
	};
	function matches(pattern, name) {
		if (isArray(pattern)) return pattern.some((p) => matches(p, name));
		else if (isString(pattern)) return pattern.split(",").includes(name);
		else if (isRegExp(pattern)) {
			pattern.lastIndex = 0;
			return pattern.test(name);
		}
		return false;
	}
	function onActivated(hook, target) {
		registerKeepAliveHook(hook, "a", target);
	}
	function onDeactivated(hook, target) {
		registerKeepAliveHook(hook, "da", target);
	}
	function registerKeepAliveHook(hook, type, target = currentInstance) {
		const wrappedHook = hook.__wdc || (hook.__wdc = () => {
			let current = target;
			while (current) {
				if (current.isDeactivated) return;
				current = current.parent;
			}
			return hook();
		});
		injectHook(type, wrappedHook, target);
		if (target) {
			let current = target.parent;
			while (current && current.parent) {
				if (isKeepAlive(current.parent.vnode)) injectToKeepAliveRoot(wrappedHook, type, target, current);
				current = current.parent;
			}
		}
	}
	function injectToKeepAliveRoot(hook, type, target, keepAliveRoot) {
		const injected = injectHook(type, hook, keepAliveRoot, true);
		const removal = injectHook("um", () => remove(keepAliveRoot[type], injected), target);
		removal.flags = 16;
	}
	function resetShapeFlag(vnode) {
		vnode.shapeFlag &= -257;
		vnode.shapeFlag &= -513;
	}
	function getInnerChild(vnode) {
		return vnode.shapeFlag & 128 ? vnode.ssContent : vnode;
	}
	function injectHook(type, hook, target = currentInstance, prepend = false) {
		if (target) {
			const hooks = target[type] || (target[type] = []);
			const wrappedHook = hook.__weh || (hook.__weh = (...args) => {
				pauseTracking();
				const reset = setCurrentInstance(target);
				const res = callWithAsyncErrorHandling(hook, target, type, args);
				reset();
				resetTracking();
				return res;
			});
			if (prepend) hooks.unshift(wrappedHook);
			else hooks.push(wrappedHook);
			return wrappedHook;
		}
	}
	var createHook = (lifecycle) => (hook, target = currentInstance) => {
		if (!isInSSRComponentSetup || lifecycle === "sp") injectHook(lifecycle, (...args) => hook(...args), target);
	};
	var onBeforeMount = createHook("bm");
	var onMounted = createHook("m");
	var onBeforeUpdate = createHook("bu");
	var onUpdated = createHook("u");
	var onBeforeUnmount = createHook("bum");
	var onUnmounted = createHook("um");
	var onServerPrefetch = createHook("sp");
	var onRenderTriggered = createHook("rtg");
	var onRenderTracked = createHook("rtc");
	function onErrorCaptured(hook, target = currentInstance) {
		injectHook("ec", hook, target);
	}
	var COMPONENTS = "components";
	function resolveComponent(name, maybeSelfReference) {
		return resolveAsset(COMPONENTS, name, true, maybeSelfReference) || name;
	}
	var NULL_DYNAMIC_COMPONENT = /* @__PURE__ */ Symbol.for("v-ndc");
	function resolveAsset(type, name, warnMissing = true, maybeSelfReference = false) {
		const instance = currentRenderingInstance || currentInstance;
		if (instance) {
			const Component = instance.type;
			if (type === COMPONENTS) {
				const selfName = getComponentName(Component, false);
				if (selfName && (selfName === name || selfName === camelize(name) || selfName === capitalize(camelize(name)))) return Component;
			}
			const res = resolve(instance[type] || Component[type], name) || resolve(instance.appContext[type], name);
			if (!res && maybeSelfReference) return Component;
			return res;
		}
	}
	function resolve(registry, name) {
		return registry && (registry[name] || registry[camelize(name)] || registry[capitalize(camelize(name))]);
	}
	function renderList(source, renderItem, cache, index) {
		let ret;
		const cached = cache && cache[index];
		const sourceIsArray = isArray(source);
		if (sourceIsArray || isString(source)) {
			const sourceIsReactiveArray = sourceIsArray && /* @__PURE__ */ isReactive(source);
			let needsWrap = false;
			let isReadonlySource = false;
			if (sourceIsReactiveArray) {
				needsWrap = !/* @__PURE__ */ isShallow(source);
				isReadonlySource = /* @__PURE__ */ isReadonly(source);
				source = shallowReadArray(source);
			}
			ret = new Array(source.length);
			for (let i = 0, l = source.length; i < l; i++) ret[i] = renderItem(needsWrap ? isReadonlySource ? toReadonly(toReactive(source[i])) : toReactive(source[i]) : source[i], i, void 0, cached && cached[i]);
		} else if (typeof source === "number") {
			if (!Number.isInteger(source) || source < 0) ret = [];
			else {
				ret = new Array(source);
				for (let i = 0; i < source; i++) ret[i] = renderItem(i + 1, i, void 0, cached && cached[i]);
			}
		} else if (isObject(source)) {
			if (source[Symbol.iterator]) ret = Array.from(source, (item, i) => renderItem(item, i, void 0, cached && cached[i]));
			else {
				const keys = Object.keys(source);
				ret = new Array(keys.length);
				for (let i = 0, l = keys.length; i < l; i++) {
					const key = keys[i];
					ret[i] = renderItem(source[key], key, i, cached && cached[i]);
				}
			}
		} else ret = [];
		if (cache) cache[index] = ret;
		return ret;
	}
	var getPublicInstance = (i) => {
		if (!i) return null;
		if (isStatefulComponent(i)) return getComponentPublicInstance(i);
		return getPublicInstance(i.parent);
	};
	var publicPropertiesMap = /* @__PURE__ */ extend(/* @__PURE__ */ Object.create(null), {
		$: (i) => i,
		$el: (i) => i.vnode.el,
		$data: (i) => i.data,
		$props: (i) => i.props,
		$attrs: (i) => i.attrs,
		$slots: (i) => i.slots,
		$refs: (i) => i.refs,
		$parent: (i) => getPublicInstance(i.parent),
		$root: (i) => getPublicInstance(i.root),
		$host: (i) => i.ce,
		$emit: (i) => i.emit,
		$options: (i) => resolveMergedOptions(i),
		$forceUpdate: (i) => i.f || (i.f = () => {
			queueJob(i.update);
		}),
		$nextTick: (i) => i.n || (i.n = nextTick.bind(i.proxy)),
		$watch: (i) => instanceWatch.bind(i)
	});
	var hasSetupBinding = (state, key) => state !== EMPTY_OBJ && !state.__isScriptSetup && hasOwn(state, key);
	var PublicInstanceProxyHandlers = {
		get({ _: instance }, key) {
			if (key === "__v_skip") return true;
			const { ctx, setupState, data, props, accessCache, type, appContext } = instance;
			if (key[0] !== "$") {
				const n = accessCache[key];
				if (n !== void 0) switch (n) {
					case 1: return setupState[key];
					case 2: return data[key];
					case 4: return ctx[key];
					case 3: return props[key];
				}
				else if (hasSetupBinding(setupState, key)) {
					accessCache[key] = 1;
					return setupState[key];
				} else if (data !== EMPTY_OBJ && hasOwn(data, key)) {
					accessCache[key] = 2;
					return data[key];
				} else if (hasOwn(props, key)) {
					accessCache[key] = 3;
					return props[key];
				} else if (ctx !== EMPTY_OBJ && hasOwn(ctx, key)) {
					accessCache[key] = 4;
					return ctx[key];
				} else if (shouldCacheAccess) accessCache[key] = 0;
			}
			const publicGetter = publicPropertiesMap[key];
			let cssModule, globalProperties;
			if (publicGetter) {
				if (key === "$attrs") track(instance.attrs, "get", "");
				return publicGetter(instance);
			} else if ((cssModule = type.__cssModules) && (cssModule = cssModule[key])) return cssModule;
			else if (ctx !== EMPTY_OBJ && hasOwn(ctx, key)) {
				accessCache[key] = 4;
				return ctx[key];
			} else if (globalProperties = appContext.config.globalProperties, hasOwn(globalProperties, key)) return globalProperties[key];
		},
		set({ _: instance }, key, value) {
			const { data, setupState, ctx } = instance;
			if (hasSetupBinding(setupState, key)) {
				setupState[key] = value;
				return true;
			} else if (data !== EMPTY_OBJ && hasOwn(data, key)) {
				data[key] = value;
				return true;
			} else if (hasOwn(instance.props, key)) return false;
			if (key[0] === "$" && key.slice(1) in instance) return false;
			else ctx[key] = value;
			return true;
		},
		has({ _: { data, setupState, accessCache, ctx, appContext, props, type } }, key) {
			let cssModules;
			return !!(accessCache[key] || data !== EMPTY_OBJ && key[0] !== "$" && hasOwn(data, key) || hasSetupBinding(setupState, key) || hasOwn(props, key) || hasOwn(ctx, key) || hasOwn(publicPropertiesMap, key) || hasOwn(appContext.config.globalProperties, key) || (cssModules = type.__cssModules) && cssModules[key]);
		},
		defineProperty(target, key, descriptor) {
			if (descriptor.get != null) target._.accessCache[key] = 0;
			else if (hasOwn(descriptor, "value")) this.set(target, key, descriptor.value, null);
			return Reflect.defineProperty(target, key, descriptor);
		}
	};
	function normalizePropsOrEmits(props) {
		return isArray(props) ? props.reduce((normalized, p) => (normalized[p] = null, normalized), {}) : props;
	}
	function mergeModels(a, b) {
		if (!a || !b) return a || b;
		if (isArray(a) && isArray(b)) return a.concat(b);
		return extend({}, normalizePropsOrEmits(a), normalizePropsOrEmits(b));
	}
	var shouldCacheAccess = true;
	function applyOptions(instance) {
		const options = resolveMergedOptions(instance);
		const publicThis = instance.proxy;
		const ctx = instance.ctx;
		shouldCacheAccess = false;
		if (options.beforeCreate) callHook(options.beforeCreate, instance, "bc");
		const { data: dataOptions, computed: computedOptions, methods, watch: watchOptions, provide: provideOptions, inject: injectOptions, created, beforeMount, mounted, beforeUpdate, updated, activated, deactivated, beforeDestroy, beforeUnmount, destroyed, unmounted, render, renderTracked, renderTriggered, errorCaptured, serverPrefetch, expose, inheritAttrs, components, directives, filters } = options;
		const checkDuplicateProperties = null;
		if (injectOptions) resolveInjections(injectOptions, ctx, checkDuplicateProperties);
		if (methods) for (const key in methods) {
			const methodHandler = methods[key];
			if (isFunction(methodHandler)) ctx[key] = methodHandler.bind(publicThis);
		}
		if (dataOptions) {
			const data = dataOptions.call(publicThis, publicThis);
			if (!isObject(data)) {} else instance.data = /* @__PURE__ */ reactive(data);
		}
		shouldCacheAccess = true;
		if (computedOptions) for (const key in computedOptions) {
			const opt = computedOptions[key];
			const c = computed({
				get: isFunction(opt) ? opt.bind(publicThis, publicThis) : isFunction(opt.get) ? opt.get.bind(publicThis, publicThis) : NOOP,
				set: !isFunction(opt) && isFunction(opt.set) ? opt.set.bind(publicThis) : NOOP
			});
			Object.defineProperty(ctx, key, {
				enumerable: true,
				configurable: true,
				get: () => c.value,
				set: (v) => c.value = v
			});
		}
		if (watchOptions) for (const key in watchOptions) createWatcher(watchOptions[key], ctx, publicThis, key);
		if (provideOptions) {
			const provides = isFunction(provideOptions) ? provideOptions.call(publicThis) : provideOptions;
			Reflect.ownKeys(provides).forEach((key) => {
				provide(key, provides[key]);
			});
		}
		if (created) callHook(created, instance, "c");
		function registerLifecycleHook(register, hook) {
			if (isArray(hook)) hook.forEach((_hook) => register(_hook.bind(publicThis)));
			else if (hook) register(hook.bind(publicThis));
		}
		registerLifecycleHook(onBeforeMount, beforeMount);
		registerLifecycleHook(onMounted, mounted);
		registerLifecycleHook(onBeforeUpdate, beforeUpdate);
		registerLifecycleHook(onUpdated, updated);
		registerLifecycleHook(onActivated, activated);
		registerLifecycleHook(onDeactivated, deactivated);
		registerLifecycleHook(onErrorCaptured, errorCaptured);
		registerLifecycleHook(onRenderTracked, renderTracked);
		registerLifecycleHook(onRenderTriggered, renderTriggered);
		registerLifecycleHook(onBeforeUnmount, beforeUnmount);
		registerLifecycleHook(onUnmounted, unmounted);
		registerLifecycleHook(onServerPrefetch, serverPrefetch);
		if (isArray(expose)) {
			if (expose.length) {
				const exposed = instance.exposed || (instance.exposed = {});
				expose.forEach((key) => {
					Object.defineProperty(exposed, key, {
						get: () => publicThis[key],
						set: (val) => publicThis[key] = val,
						enumerable: true
					});
				});
			} else if (!instance.exposed) instance.exposed = {};
		}
		if (render && instance.render === NOOP) instance.render = render;
		if (inheritAttrs != null) instance.inheritAttrs = inheritAttrs;
		if (components) instance.components = components;
		if (directives) instance.directives = directives;
		if (serverPrefetch) markAsyncBoundary(instance);
	}
	function resolveInjections(injectOptions, ctx, checkDuplicateProperties = NOOP) {
		if (isArray(injectOptions)) injectOptions = normalizeInject(injectOptions);
		for (const key in injectOptions) {
			const opt = injectOptions[key];
			let injected;
			if (isObject(opt)) {
				if ("default" in opt) injected = inject(opt.from || key, opt.default, true);
				else injected = inject(opt.from || key);
			} else injected = inject(opt);
			if (/* @__PURE__ */ isRef(injected)) Object.defineProperty(ctx, key, {
				enumerable: true,
				configurable: true,
				get: () => injected.value,
				set: (v) => injected.value = v
			});
			else ctx[key] = injected;
		}
	}
	function callHook(hook, instance, type) {
		callWithAsyncErrorHandling(isArray(hook) ? hook.map((h) => h.bind(instance.proxy)) : hook.bind(instance.proxy), instance, type);
	}
	function createWatcher(raw, ctx, publicThis, key) {
		let getter = key.includes(".") ? createPathGetter(publicThis, key) : () => publicThis[key];
		if (isString(raw)) {
			const handler = ctx[raw];
			if (isFunction(handler)) watch(getter, handler);
		} else if (isFunction(raw)) watch(getter, raw.bind(publicThis));
		else if (isObject(raw)) {
			if (isArray(raw)) raw.forEach((r) => createWatcher(r, ctx, publicThis, key));
			else {
				const handler = isFunction(raw.handler) ? raw.handler.bind(publicThis) : ctx[raw.handler];
				if (isFunction(handler)) watch(getter, handler, raw);
			}
		}
	}
	function resolveMergedOptions(instance) {
		const base = instance.type;
		const { mixins, extends: extendsOptions } = base;
		const { mixins: globalMixins, optionsCache: cache, config: { optionMergeStrategies } } = instance.appContext;
		const cached = cache.get(base);
		let resolved;
		if (cached) resolved = cached;
		else if (!globalMixins.length && !mixins && !extendsOptions) resolved = base;
		else {
			resolved = {};
			if (globalMixins.length) globalMixins.forEach((m) => mergeOptions(resolved, m, optionMergeStrategies, true));
			mergeOptions(resolved, base, optionMergeStrategies);
		}
		if (isObject(base)) cache.set(base, resolved);
		return resolved;
	}
	function mergeOptions(to, from, strats, asMixin = false) {
		const { mixins, extends: extendsOptions } = from;
		if (extendsOptions) mergeOptions(to, extendsOptions, strats, true);
		if (mixins) mixins.forEach((m) => mergeOptions(to, m, strats, true));
		for (const key in from) if (asMixin && key === "expose") {} else {
			const strat = internalOptionMergeStrats[key] || strats && strats[key];
			to[key] = strat ? strat(to[key], from[key]) : from[key];
		}
		return to;
	}
	var internalOptionMergeStrats = {
		data: mergeDataFn,
		props: mergeEmitsOrPropsOptions,
		emits: mergeEmitsOrPropsOptions,
		methods: mergeObjectOptions,
		computed: mergeObjectOptions,
		beforeCreate: mergeAsArray,
		created: mergeAsArray,
		beforeMount: mergeAsArray,
		mounted: mergeAsArray,
		beforeUpdate: mergeAsArray,
		updated: mergeAsArray,
		beforeDestroy: mergeAsArray,
		beforeUnmount: mergeAsArray,
		destroyed: mergeAsArray,
		unmounted: mergeAsArray,
		activated: mergeAsArray,
		deactivated: mergeAsArray,
		errorCaptured: mergeAsArray,
		serverPrefetch: mergeAsArray,
		components: mergeObjectOptions,
		directives: mergeObjectOptions,
		watch: mergeWatchOptions,
		provide: mergeDataFn,
		inject: mergeInject
	};
	function mergeDataFn(to, from) {
		if (!from) return to;
		if (!to) return from;
		return function mergedDataFn() {
			return extend(isFunction(to) ? to.call(this, this) : to, isFunction(from) ? from.call(this, this) : from);
		};
	}
	function mergeInject(to, from) {
		return mergeObjectOptions(normalizeInject(to), normalizeInject(from));
	}
	function normalizeInject(raw) {
		if (isArray(raw)) {
			const res = {};
			for (let i = 0; i < raw.length; i++) res[raw[i]] = raw[i];
			return res;
		}
		return raw;
	}
	function mergeAsArray(to, from) {
		return to ? [...new Set([].concat(to, from))] : from;
	}
	function mergeObjectOptions(to, from) {
		return to ? extend(/* @__PURE__ */ Object.create(null), to, from) : from;
	}
	function mergeEmitsOrPropsOptions(to, from) {
		if (to) {
			if (isArray(to) && isArray(from)) return [.../* @__PURE__ */ new Set([...to, ...from])];
			return extend(/* @__PURE__ */ Object.create(null), normalizePropsOrEmits(to), normalizePropsOrEmits(from != null ? from : {}));
		} else return from;
	}
	function mergeWatchOptions(to, from) {
		if (!to) return from;
		if (!from) return to;
		const merged = extend(/* @__PURE__ */ Object.create(null), to);
		for (const key in from) merged[key] = mergeAsArray(to[key], from[key]);
		return merged;
	}
	function createAppContext() {
		return {
			app: null,
			config: {
				isNativeTag: NO,
				performance: false,
				globalProperties: {},
				optionMergeStrategies: {},
				errorHandler: void 0,
				warnHandler: void 0,
				compilerOptions: {}
			},
			mixins: [],
			components: {},
			directives: {},
			provides: /* @__PURE__ */ Object.create(null),
			optionsCache: /* @__PURE__ */ new WeakMap(),
			propsCache: /* @__PURE__ */ new WeakMap(),
			emitsCache: /* @__PURE__ */ new WeakMap()
		};
	}
	var uid$1 = 0;
	function createAppAPI(render, hydrate) {
		return function createApp(rootComponent, rootProps = null) {
			if (!isFunction(rootComponent)) rootComponent = extend({}, rootComponent);
			if (rootProps != null && !isObject(rootProps)) rootProps = null;
			const context = createAppContext();
			const installedPlugins = /* @__PURE__ */ new WeakSet();
			const pluginCleanupFns = [];
			let isMounted = false;
			const app = context.app = {
				_uid: uid$1++,
				_component: rootComponent,
				_props: rootProps,
				_container: null,
				_context: context,
				_instance: null,
				version,
				get config() {
					return context.config;
				},
				set config(v) {},
				use(plugin, ...options) {
					if (installedPlugins.has(plugin)) {} else if (plugin && isFunction(plugin.install)) {
						installedPlugins.add(plugin);
						plugin.install(app, ...options);
					} else if (isFunction(plugin)) {
						installedPlugins.add(plugin);
						plugin(app, ...options);
					}
					return app;
				},
				mixin(mixin) {
					if (!context.mixins.includes(mixin)) context.mixins.push(mixin);
					return app;
				},
				component(name, component) {
					if (!component) return context.components[name];
					context.components[name] = component;
					return app;
				},
				directive(name, directive) {
					if (!directive) return context.directives[name];
					context.directives[name] = directive;
					return app;
				},
				mount(rootContainer, isHydrate, namespace) {
					if (!isMounted) {
						const vnode = app._ceVNode || createVNode(rootComponent, rootProps);
						vnode.appContext = context;
						if (namespace === true) namespace = "svg";
						else if (namespace === false) namespace = void 0;
						if (isHydrate && hydrate) hydrate(vnode, rootContainer);
						else render(vnode, rootContainer, namespace);
						isMounted = true;
						app._container = rootContainer;
						rootContainer.__vue_app__ = app;
						return getComponentPublicInstance(vnode.component);
					}
				},
				onUnmount(cleanupFn) {
					pluginCleanupFns.push(cleanupFn);
				},
				unmount() {
					if (isMounted) {
						callWithAsyncErrorHandling(pluginCleanupFns, app._instance, 16);
						render(null, app._container);
						delete app._container.__vue_app__;
					}
				},
				provide(key, value) {
					context.provides[key] = value;
					return app;
				},
				runWithContext(fn) {
					const lastApp = currentApp;
					currentApp = app;
					try {
						return fn();
					} finally {
						currentApp = lastApp;
					}
				}
			};
			return app;
		};
	}
	var currentApp = null;
	function useModel(props, name, options = EMPTY_OBJ) {
		const i = getCurrentInstance();
		const camelizedName = camelize(name);
		const hyphenatedName = hyphenate(name);
		const modifiers = getModelModifiers(props, camelizedName);
		const res = customRef((track, trigger) => {
			let localValue;
			let prevSetValue = EMPTY_OBJ;
			let prevEmittedValue;
			watchSyncEffect(() => {
				const propValue = props[camelizedName];
				if (hasChanged(localValue, propValue)) {
					localValue = propValue;
					trigger();
				}
			});
			return {
				get() {
					track();
					return options.get ? options.get(localValue) : localValue;
				},
				set(value) {
					const emittedValue = options.set ? options.set(value) : value;
					if (!hasChanged(emittedValue, localValue) && !(prevSetValue !== EMPTY_OBJ && hasChanged(value, prevSetValue))) return;
					const rawProps = i.vnode.props;
					const hasVModel = !!(rawProps && (name in rawProps || camelizedName in rawProps || hyphenatedName in rawProps) && (`onUpdate:${name}` in rawProps || `onUpdate:${camelizedName}` in rawProps || `onUpdate:${hyphenatedName}` in rawProps));
					if (!hasVModel) {
						localValue = value;
						trigger();
					}
					i.emit(`update:${name}`, emittedValue);
					if (hasChanged(value, prevSetValue) && (hasChanged(value, emittedValue) && !hasChanged(emittedValue, prevEmittedValue) || hasVModel && prevSetValue !== EMPTY_OBJ && !hasChanged(emittedValue, localValue))) trigger();
					prevSetValue = value;
					prevEmittedValue = emittedValue;
				}
			};
		});
		res[Symbol.iterator] = () => {
			let i2 = 0;
			return { next() {
				if (i2 < 2) return {
					value: i2++ ? modifiers || EMPTY_OBJ : res,
					done: false
				};
				else return { done: true };
			} };
		};
		return res;
	}
	var getModelModifiers = (props, modelName) => {
		return modelName === "modelValue" || modelName === "model-value" ? props.modelModifiers : props[`${modelName}Modifiers`] || props[`${camelize(modelName)}Modifiers`] || props[`${hyphenate(modelName)}Modifiers`];
	};
	function emit(instance, event, ...rawArgs) {
		if (instance.isUnmounted) return;
		const props = instance.vnode.props || EMPTY_OBJ;
		let args = rawArgs;
		const isModelListener = event.startsWith("update:");
		const modifiers = isModelListener && getModelModifiers(props, event.slice(7));
		if (modifiers) {
			if (modifiers.trim) args = rawArgs.map((a) => isString(a) ? a.trim() : a);
			if (modifiers.number) args = args.map(looseToNumber);
		}
		let handlerName;
		let handler = props[handlerName = toHandlerKey(event)] || props[handlerName = toHandlerKey(camelize(event))];
		if (!handler && isModelListener) handler = props[handlerName = toHandlerKey(hyphenate(event))];
		if (handler) callWithAsyncErrorHandling(handler, instance, 6, args);
		const onceHandler = props[handlerName + `Once`];
		if (onceHandler) {
			if (!instance.emitted) instance.emitted = {};
			else if (instance.emitted[handlerName]) return;
			instance.emitted[handlerName] = true;
			callWithAsyncErrorHandling(onceHandler, instance, 6, args);
		}
	}
	var mixinEmitsCache = /* @__PURE__ */ new WeakMap();
	function normalizeEmitsOptions(comp, appContext, asMixin = false) {
		const cache = asMixin ? mixinEmitsCache : appContext.emitsCache;
		const cached = cache.get(comp);
		if (cached !== void 0) return cached;
		const raw = comp.emits;
		let normalized = {};
		let hasExtends = false;
		if (!isFunction(comp)) {
			const extendEmits = (raw2) => {
				const normalizedFromExtend = normalizeEmitsOptions(raw2, appContext, true);
				if (normalizedFromExtend) {
					hasExtends = true;
					extend(normalized, normalizedFromExtend);
				}
			};
			if (!asMixin && appContext.mixins.length) appContext.mixins.forEach(extendEmits);
			if (comp.extends) extendEmits(comp.extends);
			if (comp.mixins) comp.mixins.forEach(extendEmits);
		}
		if (!raw && !hasExtends) {
			if (isObject(comp)) cache.set(comp, null);
			return null;
		}
		if (isArray(raw)) raw.forEach((key) => normalized[key] = null);
		else extend(normalized, raw);
		if (isObject(comp)) cache.set(comp, normalized);
		return normalized;
	}
	function isEmitListener(options, key) {
		if (!options || !isOn(key)) return false;
		key = key.slice(2);
		key = key === "Once" ? key : key.replace(/Once$/, "");
		return hasOwn(options, key[0].toLowerCase() + key.slice(1)) || hasOwn(options, hyphenate(key)) || hasOwn(options, key);
	}
	function renderComponentRoot(instance) {
		const { type: Component, vnode, proxy, withProxy, propsOptions: [propsOptions], slots, attrs, emit, render, renderCache, props, data, setupState, ctx, inheritAttrs } = instance;
		const prev = setCurrentRenderingInstance(instance);
		let result;
		let fallthroughAttrs;
		try {
			if (vnode.shapeFlag & 4) {
				const proxyToUse = withProxy || proxy;
				const thisProxy = proxyToUse;
				result = normalizeVNode(render.call(thisProxy, proxyToUse, renderCache, props, setupState, data, ctx));
				fallthroughAttrs = attrs;
			} else {
				const render2 = Component;
				result = normalizeVNode(render2.length > 1 ? render2(props, {
					attrs,
					slots,
					emit
				}) : render2(props, null));
				fallthroughAttrs = Component.props ? attrs : getFunctionalFallthrough(attrs);
			}
		} catch (err) {
			blockStack.length = 0;
			handleError(err, instance, 1);
			result = createVNode(Comment);
		}
		let root = result;
		if (fallthroughAttrs && inheritAttrs !== false) {
			const keys = Object.keys(fallthroughAttrs);
			const { shapeFlag } = root;
			if (keys.length) {
				if (shapeFlag & 7) {
					if (propsOptions && keys.some(isModelListener)) fallthroughAttrs = filterModelListeners(fallthroughAttrs, propsOptions);
					root = cloneVNode(root, fallthroughAttrs, false, true);
				}
			}
		}
		if (vnode.dirs) {
			root = cloneVNode(root, null, false, true);
			root.dirs = root.dirs ? root.dirs.concat(vnode.dirs) : vnode.dirs;
		}
		if (vnode.transition) setTransitionHooks(isTeleport(root.type) ? getInnerChild$1(root) || root : root, vnode.transition);
		result = root;
		setCurrentRenderingInstance(prev);
		return result;
	}
	function filterSingleRoot(children, recurse = true) {
		let singleRoot;
		for (let i = 0; i < children.length; i++) {
			const child = children[i];
			if (isVNode(child)) {
				if (child.type !== Comment || child.children === "v-if") {
					if (singleRoot) return;
					else singleRoot = child;
				}
			} else return;
		}
		return singleRoot;
	}
	var getFunctionalFallthrough = (attrs) => {
		let res;
		for (const key in attrs) if (key === "class" || key === "style" || isOn(key)) (res || (res = {}))[key] = attrs[key];
		return res;
	};
	var filterModelListeners = (attrs, props) => {
		const res = {};
		for (const key in attrs) if (!isModelListener(key) || !(key.slice(9) in props)) res[key] = attrs[key];
		return res;
	};
	function shouldUpdateComponent(prevVNode, nextVNode, optimized) {
		const { props: prevProps, children: prevChildren, component } = prevVNode;
		const { props: nextProps, children: nextChildren, patchFlag } = nextVNode;
		const emits = component.emitsOptions;
		if (nextVNode.dirs || nextVNode.transition) return true;
		if (optimized && patchFlag >= 0) {
			if (patchFlag & 1024) return true;
			if (patchFlag & 16) {
				if (!prevProps) return !!nextProps;
				return hasPropsChanged(prevProps, nextProps, emits);
			} else if (patchFlag & 8) {
				const dynamicProps = nextVNode.dynamicProps;
				for (let i = 0; i < dynamicProps.length; i++) {
					const key = dynamicProps[i];
					if (hasPropValueChanged(nextProps, prevProps, key) && !isEmitListener(emits, key)) return true;
				}
			}
		} else {
			if (prevChildren || nextChildren) {
				if (!nextChildren || !nextChildren.$stable) return true;
			}
			if (prevProps === nextProps) return false;
			if (!prevProps) return !!nextProps;
			if (!nextProps) return true;
			return hasPropsChanged(prevProps, nextProps, emits);
		}
		return false;
	}
	function hasPropsChanged(prevProps, nextProps, emitsOptions) {
		const nextKeys = Object.keys(nextProps);
		if (nextKeys.length !== Object.keys(prevProps).length) return true;
		for (let i = 0; i < nextKeys.length; i++) {
			const key = nextKeys[i];
			if (!hasOwn(prevProps, key) || hasPropValueChanged(nextProps, prevProps, key) && !isEmitListener(emitsOptions, key)) return true;
		}
		return false;
	}
	function hasPropValueChanged(nextProps, prevProps, key) {
		const nextProp = nextProps[key];
		const prevProp = prevProps[key];
		if (key === "style" && isObject(nextProp) && isObject(prevProp)) return !looseEqual(nextProp, prevProp);
		return nextProp !== prevProp;
	}
	function updateHOCHostEl({ vnode, parent, suspense }, el) {
		while (parent) {
			const root = parent.subTree;
			if (root.suspense && root.suspense.activeBranch === vnode) {
				root.suspense.vnode.el = root.el = el;
				vnode = root;
			}
			if (root === vnode) {
				(vnode = parent.vnode).el = el;
				parent = parent.parent;
			} else break;
		}
		if (suspense && suspense.activeBranch === vnode) suspense.vnode.el = el;
	}
	var internalObjectProto = {};
	var createInternalObject = () => Object.create(internalObjectProto);
	var isInternalObject = (obj) => Object.getPrototypeOf(obj) === internalObjectProto;
	function initProps(instance, rawProps, isStateful, isSSR = false) {
		const props = {};
		const attrs = createInternalObject();
		instance.propsDefaults = /* @__PURE__ */ Object.create(null);
		setFullProps(instance, rawProps, props, attrs);
		for (const key in instance.propsOptions[0]) if (!(key in props)) props[key] = void 0;
		if (isStateful) instance.props = isSSR ? props : /* @__PURE__ */ shallowReactive(props);
		else if (!instance.type.props) instance.props = attrs;
		else instance.props = props;
		instance.attrs = attrs;
	}
	function updateProps(instance, rawProps, rawPrevProps, optimized) {
		const { props, attrs, vnode: { patchFlag } } = instance;
		const rawCurrentProps = /* @__PURE__ */ toRaw(props);
		const [options] = instance.propsOptions;
		let hasAttrsChanged = false;
		if ((optimized || patchFlag > 0) && !(patchFlag & 16)) {
			if (patchFlag & 8) {
				const propsToUpdate = instance.vnode.dynamicProps;
				for (let i = 0; i < propsToUpdate.length; i++) {
					let key = propsToUpdate[i];
					if (isEmitListener(instance.emitsOptions, key)) continue;
					const value = rawProps[key];
					if (options) {
						if (hasOwn(attrs, key)) {
							if (value !== attrs[key]) {
								attrs[key] = value;
								hasAttrsChanged = true;
							}
						} else {
							const camelizedKey = camelize(key);
							props[camelizedKey] = resolvePropValue(options, rawCurrentProps, camelizedKey, value, instance, false);
						}
					} else if (value !== attrs[key]) {
						attrs[key] = value;
						hasAttrsChanged = true;
					}
				}
			}
		} else {
			if (setFullProps(instance, rawProps, props, attrs)) hasAttrsChanged = true;
			let kebabKey;
			for (const key in rawCurrentProps) if (!rawProps || !hasOwn(rawProps, key) && ((kebabKey = hyphenate(key)) === key || !hasOwn(rawProps, kebabKey))) {
				if (options) {
					if (rawPrevProps && (rawPrevProps[key] !== void 0 || rawPrevProps[kebabKey] !== void 0)) props[key] = resolvePropValue(options, rawCurrentProps, key, void 0, instance, true);
				} else delete props[key];
			}
			if (attrs !== rawCurrentProps) {
				for (const key in attrs) if (!rawProps || !hasOwn(rawProps, key) && true) {
					delete attrs[key];
					hasAttrsChanged = true;
				}
			}
		}
		if (hasAttrsChanged) trigger(instance.attrs, "set", "");
	}
	function setFullProps(instance, rawProps, props, attrs) {
		const [options, needCastKeys] = instance.propsOptions;
		let hasAttrsChanged = false;
		let rawCastValues;
		if (rawProps) for (let key in rawProps) {
			if (isReservedProp(key)) continue;
			const value = rawProps[key];
			let camelKey;
			if (options && hasOwn(options, camelKey = camelize(key))) {
				if (!needCastKeys || !needCastKeys.includes(camelKey)) props[camelKey] = value;
				else (rawCastValues || (rawCastValues = {}))[camelKey] = value;
			} else if (!isEmitListener(instance.emitsOptions, key)) {
				if (!(key in attrs) || value !== attrs[key]) {
					attrs[key] = value;
					hasAttrsChanged = true;
				}
			}
		}
		if (needCastKeys) {
			const rawCurrentProps = /* @__PURE__ */ toRaw(props);
			const castValues = rawCastValues || EMPTY_OBJ;
			for (let i = 0; i < needCastKeys.length; i++) {
				const key = needCastKeys[i];
				props[key] = resolvePropValue(options, rawCurrentProps, key, castValues[key], instance, !hasOwn(castValues, key));
			}
		}
		return hasAttrsChanged;
	}
	function resolvePropValue(options, props, key, value, instance, isAbsent) {
		const opt = options[key];
		if (opt != null) {
			const hasDefault = hasOwn(opt, "default");
			if (hasDefault && value === void 0) {
				const defaultValue = opt.default;
				if (opt.type !== Function && !opt.skipFactory && isFunction(defaultValue)) {
					const { propsDefaults } = instance;
					if (key in propsDefaults) value = propsDefaults[key];
					else {
						const reset = setCurrentInstance(instance);
						value = propsDefaults[key] = defaultValue.call(null, props);
						reset();
					}
				} else value = defaultValue;
				if (instance.ce) instance.ce._setProp(key, value);
			}
			if (opt[0]) {
				if (isAbsent && !hasDefault) value = false;
				else if (opt[1] && (value === "" || value === hyphenate(key))) value = true;
			}
		}
		return value;
	}
	var mixinPropsCache = /* @__PURE__ */ new WeakMap();
	function normalizePropsOptions(comp, appContext, asMixin = false) {
		const cache = asMixin ? mixinPropsCache : appContext.propsCache;
		const cached = cache.get(comp);
		if (cached) return cached;
		const raw = comp.props;
		const normalized = {};
		const needCastKeys = [];
		let hasExtends = false;
		if (!isFunction(comp)) {
			const extendProps = (raw2) => {
				hasExtends = true;
				const [props, keys] = normalizePropsOptions(raw2, appContext, true);
				extend(normalized, props);
				if (keys) needCastKeys.push(...keys);
			};
			if (!asMixin && appContext.mixins.length) appContext.mixins.forEach(extendProps);
			if (comp.extends) extendProps(comp.extends);
			if (comp.mixins) comp.mixins.forEach(extendProps);
		}
		if (!raw && !hasExtends) {
			if (isObject(comp)) cache.set(comp, EMPTY_ARR);
			return EMPTY_ARR;
		}
		if (isArray(raw)) for (let i = 0; i < raw.length; i++) {
			const normalizedKey = camelize(raw[i]);
			if (validatePropName(normalizedKey)) normalized[normalizedKey] = EMPTY_OBJ;
		}
		else if (raw) for (const key in raw) {
			const normalizedKey = camelize(key);
			if (validatePropName(normalizedKey)) {
				const opt = raw[key];
				const prop = normalized[normalizedKey] = isArray(opt) || isFunction(opt) ? { type: opt } : extend({}, opt);
				const propType = prop.type;
				let shouldCast = false;
				let shouldCastTrue = true;
				if (isArray(propType)) for (let index = 0; index < propType.length; ++index) {
					const type = propType[index];
					const typeName = isFunction(type) && type.name;
					if (typeName === "Boolean") {
						shouldCast = true;
						break;
					} else if (typeName === "String") shouldCastTrue = false;
				}
				else shouldCast = isFunction(propType) && propType.name === "Boolean";
				prop[0] = shouldCast;
				prop[1] = shouldCastTrue;
				if (shouldCast || hasOwn(prop, "default")) needCastKeys.push(normalizedKey);
			}
		}
		const res = [normalized, needCastKeys];
		if (isObject(comp)) cache.set(comp, res);
		return res;
	}
	function validatePropName(key) {
		if (key[0] !== "$" && !isReservedProp(key)) return true;
		return false;
	}
	var isInternalKey = (key) => key === "_" || key === "_ctx" || key === "$stable";
	var normalizeSlotValue = (value) => isArray(value) ? value.map(normalizeVNode) : [normalizeVNode(value)];
	var normalizeSlot = (key, rawSlot, ctx) => {
		if (rawSlot._n) return rawSlot;
		const normalized = withCtx((...args) => {
			return normalizeSlotValue(rawSlot(...args));
		}, ctx);
		normalized._c = false;
		return normalized;
	};
	var normalizeObjectSlots = (rawSlots, slots, instance) => {
		const ctx = rawSlots._ctx;
		for (const key in rawSlots) {
			if (isInternalKey(key)) continue;
			const value = rawSlots[key];
			if (isFunction(value)) slots[key] = normalizeSlot(key, value, ctx);
			else if (value != null) {
				const normalized = normalizeSlotValue(value);
				slots[key] = () => normalized;
			}
		}
	};
	var normalizeVNodeSlots = (instance, children) => {
		const normalized = normalizeSlotValue(children);
		instance.slots.default = () => normalized;
	};
	var assignSlots = (slots, children, optimized) => {
		for (const key in children) if (optimized || !isInternalKey(key)) slots[key] = children[key];
	};
	var initSlots = (instance, children, optimized) => {
		const slots = instance.slots = createInternalObject();
		if (instance.vnode.shapeFlag & 32) {
			const type = children._;
			if (type) {
				assignSlots(slots, children, optimized);
				if (optimized) def(slots, "_", type, true);
			} else normalizeObjectSlots(children, slots);
		} else if (children) normalizeVNodeSlots(instance, children);
	};
	var updateSlots = (instance, children, optimized) => {
		const { vnode, slots } = instance;
		let needDeletionCheck = true;
		let deletionComparisonTarget = EMPTY_OBJ;
		if (vnode.shapeFlag & 32) {
			const type = children._;
			if (type) {
				if (optimized && type === 1) needDeletionCheck = false;
				else assignSlots(slots, children, optimized);
			} else {
				needDeletionCheck = !children.$stable;
				normalizeObjectSlots(children, slots);
			}
			deletionComparisonTarget = children;
		} else if (children) {
			normalizeVNodeSlots(instance, children);
			deletionComparisonTarget = { default: 1 };
		}
		if (needDeletionCheck) {
			for (const key in slots) if (!isInternalKey(key) && deletionComparisonTarget[key] == null) delete slots[key];
		}
	};
	var queuePostRenderEffect = queueEffectWithSuspense;
	function createRenderer(options) {
		return baseCreateRenderer(options);
	}
	function baseCreateRenderer(options, createHydrationFns) {
		const target = getGlobalThis();
		target.__VUE__ = true;
		const { insert: hostInsert, remove: hostRemove, patchProp: hostPatchProp, createElement: hostCreateElement, createText: hostCreateText, createComment: hostCreateComment, setText: hostSetText, setElementText: hostSetElementText, parentNode: hostParentNode, nextSibling: hostNextSibling, setScopeId: hostSetScopeId = NOOP, insertStaticContent: hostInsertStaticContent } = options;
		const patch = (n1, n2, container, anchor = null, parentComponent = null, parentSuspense = null, namespace = void 0, slotScopeIds = null, optimized = !!n2.dynamicChildren) => {
			if (n1 === n2) return;
			if (n1 && !isSameVNodeType(n1, n2)) {
				anchor = getNextHostNode(n1);
				unmount(n1, parentComponent, parentSuspense, true);
				n1 = null;
			}
			if (n2.patchFlag === -2) {
				optimized = false;
				n2.dynamicChildren = null;
			}
			if (n2.dynamicChildren && n1 && n1.dynamicChildren && n1.dynamicChildren.hasOnce) {
				if (n2.dynamicChildren === EMPTY_ARR) n2.dynamicChildren = [];
				n2.dynamicChildren.hasOnce = true;
			}
			const { type, ref, shapeFlag } = n2;
			switch (type) {
				case Text:
					processText(n1, n2, container, anchor);
					break;
				case Comment:
					processCommentNode(n1, n2, container, anchor);
					break;
				case Static:
					if (n1 == null) mountStaticNode(n2, container, anchor, namespace);
					break;
				case Fragment:
					processFragment(n1, n2, container, anchor, parentComponent, parentSuspense, namespace, slotScopeIds, optimized);
					break;
				default: if (shapeFlag & 1) processElement(n1, n2, container, anchor, parentComponent, parentSuspense, namespace, slotScopeIds, optimized);
				else if (shapeFlag & 6) processComponent(n1, n2, container, anchor, parentComponent, parentSuspense, namespace, slotScopeIds, optimized);
				else if (shapeFlag & 64) type.process(n1, n2, container, anchor, parentComponent, parentSuspense, namespace, slotScopeIds, optimized, internals);
				else if (shapeFlag & 128) type.process(n1, n2, container, anchor, parentComponent, parentSuspense, namespace, slotScopeIds, optimized, internals);
			}
			if (ref != null && parentComponent) setRef(ref, n1 && n1.ref, parentSuspense, n2 || n1, !n2);
			else if (ref == null && n1 && n1.ref != null) setRef(n1.ref, null, parentSuspense, n1, true);
		};
		const processText = (n1, n2, container, anchor) => {
			if (n1 == null) hostInsert(n2.el = hostCreateText(n2.children), container, anchor);
			else {
				const el = n2.el = n1.el;
				if (n2.children !== n1.children) hostSetText(el, n2.children);
			}
		};
		const processCommentNode = (n1, n2, container, anchor) => {
			if (n1 == null) hostInsert(n2.el = hostCreateComment(n2.children || ""), container, anchor);
			else n2.el = n1.el;
		};
		const mountStaticNode = (n2, container, anchor, namespace) => {
			[n2.el, n2.anchor] = hostInsertStaticContent(n2.children, container, anchor, namespace, n2.el, n2.anchor);
		};
		const moveStaticNode = ({ el, anchor }, container, nextSibling) => {
			let next;
			while (el && el !== anchor) {
				next = hostNextSibling(el);
				hostInsert(el, container, nextSibling);
				el = next;
			}
			hostInsert(anchor, container, nextSibling);
		};
		const removeStaticNode = ({ el, anchor }) => {
			let next;
			while (el && el !== anchor) {
				next = hostNextSibling(el);
				hostRemove(el);
				el = next;
			}
			hostRemove(anchor);
		};
		const processElement = (n1, n2, container, anchor, parentComponent, parentSuspense, namespace, slotScopeIds, optimized) => {
			if (n2.type === "svg") namespace = "svg";
			else if (n2.type === "math") namespace = "mathml";
			if (n1 == null) mountElement(n2, container, anchor, parentComponent, parentSuspense, namespace, slotScopeIds, optimized);
			else {
				const customElement = n1.el && n1.el._isVueCE ? n1.el : null;
				try {
					if (customElement) customElement._beginPatch();
					patchElement(n1, n2, parentComponent, parentSuspense, namespace, slotScopeIds, optimized);
				} finally {
					if (customElement) customElement._endPatch();
				}
			}
		};
		const mountElement = (vnode, container, anchor, parentComponent, parentSuspense, namespace, slotScopeIds, optimized) => {
			let el;
			let vnodeHook;
			const { props, shapeFlag, transition, dirs } = vnode;
			el = vnode.el = hostCreateElement(vnode.type, namespace, props && props.is, props);
			if (shapeFlag & 8) hostSetElementText(el, vnode.children);
			else if (shapeFlag & 16) mountChildren(vnode.children, el, null, parentComponent, parentSuspense, resolveChildrenNamespace(vnode, namespace), slotScopeIds, optimized);
			if (dirs) invokeDirectiveHook(vnode, null, parentComponent, "created");
			setScopeId(el, vnode, vnode.scopeId, slotScopeIds, parentComponent);
			if (props) {
				for (const key in props) if (key !== "value" && !isReservedProp(key)) hostPatchProp(el, key, null, props[key], namespace, parentComponent);
				if ("value" in props) hostPatchProp(el, "value", null, props.value, namespace);
				if (vnodeHook = props.onVnodeBeforeMount) invokeVNodeHook(vnodeHook, parentComponent, vnode);
			}
			if (dirs) invokeDirectiveHook(vnode, null, parentComponent, "beforeMount");
			const needCallTransitionHooks = needTransition(parentSuspense, transition);
			if (needCallTransitionHooks) transition.beforeEnter(el);
			else if (transition && !transition.persisted) el[deferredEnterKey] = true;
			hostInsert(el, container, anchor);
			if ((vnodeHook = props && props.onVnodeMounted) || needCallTransitionHooks || dirs) queuePostRenderEffect(() => {
				try {
					vnodeHook && invokeVNodeHook(vnodeHook, parentComponent, vnode);
					needCallTransitionHooks && transition.enter(el);
					dirs && invokeDirectiveHook(vnode, null, parentComponent, "mounted");
				} finally {}
			}, parentSuspense);
		};
		const setScopeId = (el, vnode, scopeId, slotScopeIds, parentComponent) => {
			if (scopeId) hostSetScopeId(el, scopeId);
			if (slotScopeIds) for (let i = 0; i < slotScopeIds.length; i++) hostSetScopeId(el, slotScopeIds[i]);
			if (parentComponent) {
				let subTree = parentComponent.subTree;
				if (vnode === subTree || isSuspense(subTree.type) && (subTree.ssContent === vnode || subTree.ssFallback === vnode)) {
					const parentVNode = parentComponent.vnode;
					setScopeId(el, parentVNode, parentVNode.scopeId, parentVNode.slotScopeIds, parentComponent.parent);
				}
			}
		};
		const mountChildren = (children, container, anchor, parentComponent, parentSuspense, namespace, slotScopeIds, optimized, start = 0) => {
			for (let i = start; i < children.length; i++) {
				const child = children[i] = optimized ? cloneIfMounted(children[i]) : normalizeVNode(children[i]);
				patch(null, child, container, anchor, parentComponent, parentSuspense, namespace, slotScopeIds, optimized);
			}
		};
		const patchElement = (n1, n2, parentComponent, parentSuspense, namespace, slotScopeIds, optimized) => {
			const el = n2.el = n1.el;
			let { patchFlag, dynamicChildren, dirs } = n2;
			patchFlag |= n1.patchFlag & 16;
			const oldProps = n1.props || EMPTY_OBJ;
			const newProps = n2.props || EMPTY_OBJ;
			let vnodeHook;
			parentComponent && toggleRecurse(parentComponent, false);
			if (vnodeHook = newProps.onVnodeBeforeUpdate) invokeVNodeHook(vnodeHook, parentComponent, n2, n1);
			if (dirs) invokeDirectiveHook(n2, n1, parentComponent, "beforeUpdate");
			parentComponent && toggleRecurse(parentComponent, true);
			if (dynamicChildren && (!n1.dynamicChildren || n1.dynamicChildren.length !== dynamicChildren.length)) {
				patchFlag = 0;
				optimized = false;
				dynamicChildren = null;
			}
			if (oldProps.innerHTML && newProps.innerHTML == null || oldProps.textContent && newProps.textContent == null) hostSetElementText(el, "");
			if (dynamicChildren) patchBlockChildren(n1.dynamicChildren, dynamicChildren, el, parentComponent, parentSuspense, resolveChildrenNamespace(n2, namespace), slotScopeIds);
			else if (!optimized) patchChildren(n1, n2, el, null, parentComponent, parentSuspense, resolveChildrenNamespace(n2, namespace), slotScopeIds, false);
			if (patchFlag > 0) {
				if (patchFlag & 16) patchProps(el, oldProps, newProps, parentComponent, namespace);
				else {
					if (patchFlag & 2) {
						if (oldProps.class !== newProps.class) hostPatchProp(el, "class", null, newProps.class, namespace);
					}
					if (patchFlag & 4) hostPatchProp(el, "style", oldProps.style, newProps.style, namespace);
					if (patchFlag & 8) {
						const propsToUpdate = n2.dynamicProps;
						for (let i = 0; i < propsToUpdate.length; i++) {
							const key = propsToUpdate[i];
							const prev = oldProps[key];
							const next = newProps[key];
							if (next !== prev || key === "value") hostPatchProp(el, key, prev, next, namespace, parentComponent);
						}
					}
				}
				if (patchFlag & 1) {
					if (n1.children !== n2.children) hostSetElementText(el, n2.children);
				}
			} else if (!optimized && dynamicChildren == null) patchProps(el, oldProps, newProps, parentComponent, namespace);
			if ((vnodeHook = newProps.onVnodeUpdated) || dirs) queuePostRenderEffect(() => {
				vnodeHook && invokeVNodeHook(vnodeHook, parentComponent, n2, n1);
				dirs && invokeDirectiveHook(n2, n1, parentComponent, "updated");
			}, parentSuspense);
		};
		const patchBlockChildren = (oldChildren, newChildren, fallbackContainer, parentComponent, parentSuspense, namespace, slotScopeIds) => {
			for (let i = 0; i < newChildren.length; i++) {
				const oldVNode = oldChildren[i];
				const newVNode = newChildren[i];
				const oldEl = oldVNode.el || resolveAsyncComponentPlaceholder(oldVNode);
				const container = oldEl && (oldVNode.type === Fragment || !isSameVNodeType(oldVNode, newVNode) || oldVNode.shapeFlag & 198) ? hostParentNode(oldEl) : fallbackContainer;
				patch(oldVNode, newVNode, container, null, parentComponent, parentSuspense, namespace, slotScopeIds, true);
			}
		};
		const patchProps = (el, oldProps, newProps, parentComponent, namespace) => {
			if (oldProps !== newProps) {
				if (oldProps !== EMPTY_OBJ) {
					for (const key in oldProps) if (!isReservedProp(key) && !(key in newProps)) hostPatchProp(el, key, oldProps[key], null, namespace, parentComponent);
				}
				for (const key in newProps) {
					if (isReservedProp(key)) continue;
					const next = newProps[key];
					const prev = oldProps[key];
					if (next !== prev && key !== "value") hostPatchProp(el, key, prev, next, namespace, parentComponent);
				}
				if ("value" in newProps) hostPatchProp(el, "value", oldProps.value, newProps.value, namespace);
			}
		};
		const processFragment = (n1, n2, container, anchor, parentComponent, parentSuspense, namespace, slotScopeIds, optimized) => {
			const fragmentStartAnchor = n2.el = n1 ? n1.el : hostCreateText("");
			const fragmentEndAnchor = n2.anchor = n1 ? n1.anchor : hostCreateText("");
			let { patchFlag, dynamicChildren, slotScopeIds: fragmentSlotScopeIds } = n2;
			if (fragmentSlotScopeIds) slotScopeIds = slotScopeIds ? slotScopeIds.concat(fragmentSlotScopeIds) : fragmentSlotScopeIds;
			if (n1 == null) {
				hostInsert(fragmentStartAnchor, container, anchor);
				hostInsert(fragmentEndAnchor, container, anchor);
				mountChildren(n2.children || [], container, fragmentEndAnchor, parentComponent, parentSuspense, namespace, slotScopeIds, optimized);
			} else if (patchFlag > 0 && patchFlag & 64 && dynamicChildren && n1.dynamicChildren && n1.dynamicChildren.length === dynamicChildren.length) {
				patchBlockChildren(n1.dynamicChildren, dynamicChildren, container, parentComponent, parentSuspense, namespace, slotScopeIds);
				if (n2.key != null || parentComponent && n2 === parentComponent.subTree) traverseStaticChildren(n1, n2, true);
			} else patchChildren(n1, n2, container, fragmentEndAnchor, parentComponent, parentSuspense, namespace, slotScopeIds, optimized);
		};
		const processComponent = (n1, n2, container, anchor, parentComponent, parentSuspense, namespace, slotScopeIds, optimized) => {
			n2.slotScopeIds = slotScopeIds;
			if (n1 == null) {
				if (n2.shapeFlag & 512) parentComponent.ctx.activate(n2, container, anchor, namespace, optimized);
				else mountComponent(n2, container, anchor, parentComponent, parentSuspense, namespace, optimized);
			} else updateComponent(n1, n2, optimized);
		};
		const mountComponent = (initialVNode, container, anchor, parentComponent, parentSuspense, namespace, optimized) => {
			const instance = initialVNode.component = createComponentInstance(initialVNode, parentComponent, parentSuspense);
			if (isKeepAlive(initialVNode)) instance.ctx.renderer = internals;
			setupComponent(instance, false, optimized);
			if (instance.asyncDep) {
				parentSuspense && parentSuspense.registerDep(instance, setupRenderEffect, optimized, namespace);
				if (!initialVNode.el) {
					const placeholder = instance.subTree = createVNode(Comment);
					processCommentNode(null, placeholder, container, anchor);
					initialVNode.placeholder = placeholder.el;
				}
			} else setupRenderEffect(instance, initialVNode, container, anchor, parentSuspense, namespace, optimized);
		};
		const updateComponent = (n1, n2, optimized) => {
			const instance = n2.component = n1.component;
			if (shouldUpdateComponent(n1, n2, optimized)) {
				if (instance.asyncDep && !instance.asyncResolved) {
					n2.el = n1.el;
					n2.placeholder = n1.placeholder;
					updateComponentPreRender(instance, n2, optimized);
					return;
				} else {
					instance.next = n2;
					instance.update();
				}
			} else {
				n2.el = n1.el;
				n2.placeholder = n1.placeholder;
				instance.vnode = n2;
			}
		};
		const setupRenderEffect = (instance, initialVNode, container, anchor, parentSuspense, namespace, optimized) => {
			const componentUpdateFn = () => {
				if (!instance.isMounted) {
					let vnodeHook;
					const { el, props } = initialVNode;
					const { bm, m, parent, root, type } = instance;
					const isAsyncWrapperVNode = isAsyncWrapper(initialVNode);
					toggleRecurse(instance, false);
					if (bm) invokeArrayFns(bm);
					if (!isAsyncWrapperVNode && (vnodeHook = props && props.onVnodeBeforeMount)) invokeVNodeHook(vnodeHook, parent, initialVNode);
					toggleRecurse(instance, true);
					if (el && hydrateNode) {
						const hydrateSubTree = () => {
							instance.subTree = renderComponentRoot(instance);
							hydrateNode(el, instance.subTree, instance, parentSuspense, null);
						};
						if (isAsyncWrapperVNode && type.__asyncHydrate) type.__asyncHydrate(el, instance, hydrateSubTree);
						else hydrateSubTree();
					} else {
						if (root.ce && root.ce._hasShadowRoot()) root.ce._injectChildStyle(type, instance.parent ? instance.parent.type : void 0);
						const subTree = instance.subTree = renderComponentRoot(instance);
						patch(null, subTree, container, anchor, instance, parentSuspense, namespace);
						initialVNode.el = subTree.el;
					}
					if (m) queuePostRenderEffect(m, parentSuspense);
					if (!isAsyncWrapperVNode && (vnodeHook = props && props.onVnodeMounted)) {
						const scopedInitialVNode = initialVNode;
						queuePostRenderEffect(() => invokeVNodeHook(vnodeHook, parent, scopedInitialVNode), parentSuspense);
					}
					if (initialVNode.shapeFlag & 256 || parent && isAsyncWrapper(parent.vnode) && parent.vnode.shapeFlag & 256) instance.a && queuePostRenderEffect(instance.a, parentSuspense);
					instance.isMounted = true;
					initialVNode = container = anchor = null;
				} else {
					let { next, bu, u, parent, vnode } = instance;
					{
						const unresolvedAsyncRoot = locateUnresolvedAsyncRoot(instance);
						if (unresolvedAsyncRoot) {
							if (next) {
								next.el = vnode.el;
								updateComponentPreRender(instance, next, optimized);
							}
							unresolvedAsyncRoot.asyncDep.then(() => {
								const retry = () => {
									if (instance.job.flags & 8) return;
									if (parentSuspense && parentSuspense.pendingBranch) queuePostRenderEffect(retry, parentSuspense);
									else update();
								};
								retry.flags = 48;
								queuePostRenderEffect(retry, parentSuspense);
							});
							return;
						}
					}
					let originNext = next;
					let vnodeHook;
					toggleRecurse(instance, false);
					if (next) {
						next.el = vnode.el;
						updateComponentPreRender(instance, next, optimized);
					} else next = vnode;
					if (bu) invokeArrayFns(bu);
					if (vnodeHook = next.props && next.props.onVnodeBeforeUpdate) invokeVNodeHook(vnodeHook, parent, next, vnode);
					toggleRecurse(instance, true);
					const nextTree = renderComponentRoot(instance);
					const prevTree = instance.subTree;
					instance.subTree = nextTree;
					patch(prevTree, nextTree, hostParentNode(prevTree.el || resolveAsyncComponentPlaceholder(prevTree)), getNextHostNode(prevTree), instance, parentSuspense, namespace);
					next.el = nextTree.el;
					if (originNext === null) updateHOCHostEl(instance, nextTree.el);
					if (u) queuePostRenderEffect(u, parentSuspense);
					if (vnodeHook = next.props && next.props.onVnodeUpdated) queuePostRenderEffect(() => invokeVNodeHook(vnodeHook, parent, next, vnode), parentSuspense);
				}
			};
			instance.scope.on();
			const effect = instance.effect = new ReactiveEffect(componentUpdateFn);
			instance.scope.off();
			const update = instance.update = effect.run.bind(effect);
			const job = instance.job = effect.runIfDirty.bind(effect);
			job.i = instance;
			job.id = instance.uid;
			effect.scheduler = () => queueJob(job);
			toggleRecurse(instance, true);
			update();
		};
		const updateComponentPreRender = (instance, nextVNode, optimized) => {
			nextVNode.component = instance;
			const prevProps = instance.vnode.props;
			instance.vnode = nextVNode;
			instance.next = null;
			updateProps(instance, nextVNode.props, prevProps, optimized);
			updateSlots(instance, nextVNode.children, optimized);
			pauseTracking();
			flushPreFlushCbs(instance);
			resetTracking();
		};
		const patchChildren = (n1, n2, container, anchor, parentComponent, parentSuspense, namespace, slotScopeIds, optimized = false) => {
			const c1 = n1 && n1.children;
			const prevShapeFlag = n1 ? n1.shapeFlag : 0;
			const c2 = n2.children;
			const { patchFlag, shapeFlag } = n2;
			if (patchFlag > 0) {
				if (patchFlag & 128) {
					patchKeyedChildren(c1, c2, container, anchor, parentComponent, parentSuspense, namespace, slotScopeIds, optimized);
					return;
				} else if (patchFlag & 256) {
					patchUnkeyedChildren(c1, c2, container, anchor, parentComponent, parentSuspense, namespace, slotScopeIds, optimized);
					return;
				}
			}
			if (shapeFlag & 8) {
				if (prevShapeFlag & 16) unmountChildren(c1, parentComponent, parentSuspense);
				if (c2 !== c1) hostSetElementText(container, c2);
			} else if (prevShapeFlag & 16) {
				if (shapeFlag & 16) patchKeyedChildren(c1, c2, container, anchor, parentComponent, parentSuspense, namespace, slotScopeIds, optimized);
				else unmountChildren(c1, parentComponent, parentSuspense, true);
			} else {
				if (prevShapeFlag & 8) hostSetElementText(container, "");
				if (shapeFlag & 16) mountChildren(c2, container, anchor, parentComponent, parentSuspense, namespace, slotScopeIds, optimized);
			}
		};
		const patchUnkeyedChildren = (c1, c2, container, anchor, parentComponent, parentSuspense, namespace, slotScopeIds, optimized) => {
			c1 = c1 || EMPTY_ARR;
			c2 = c2 || EMPTY_ARR;
			const oldLength = c1.length;
			const newLength = c2.length;
			const commonLength = Math.min(oldLength, newLength);
			let i = 0;
			for (; i < commonLength; i++) {
				const nextChild = c2[i] = optimized ? cloneIfMounted(c2[i]) : normalizeVNode(c2[i]);
				patch(c1[i], nextChild, container, null, parentComponent, parentSuspense, namespace, slotScopeIds, optimized);
			}
			if (oldLength > newLength) unmountChildren(c1, parentComponent, parentSuspense, true, false, commonLength);
			else mountChildren(c2, container, anchor, parentComponent, parentSuspense, namespace, slotScopeIds, optimized, commonLength);
		};
		const patchKeyedChildren = (c1, c2, container, parentAnchor, parentComponent, parentSuspense, namespace, slotScopeIds, optimized) => {
			let i = 0;
			const l2 = c2.length;
			let e1 = c1.length - 1;
			let e2 = l2 - 1;
			while (i <= e1 && i <= e2) {
				const n1 = c1[i];
				const n2 = c2[i] = optimized ? cloneIfMounted(c2[i]) : normalizeVNode(c2[i]);
				if (isSameVNodeType(n1, n2)) patch(n1, n2, container, null, parentComponent, parentSuspense, namespace, slotScopeIds, optimized);
				else break;
				i++;
			}
			while (i <= e1 && i <= e2) {
				const n1 = c1[e1];
				const n2 = c2[e2] = optimized ? cloneIfMounted(c2[e2]) : normalizeVNode(c2[e2]);
				if (isSameVNodeType(n1, n2)) patch(n1, n2, container, null, parentComponent, parentSuspense, namespace, slotScopeIds, optimized);
				else break;
				e1--;
				e2--;
			}
			if (i > e1) {
				if (i <= e2) {
					const nextPos = e2 + 1;
					const anchor = nextPos < l2 ? c2[nextPos].el : parentAnchor;
					while (i <= e2) {
						patch(null, c2[i] = optimized ? cloneIfMounted(c2[i]) : normalizeVNode(c2[i]), container, anchor, parentComponent, parentSuspense, namespace, slotScopeIds, optimized);
						i++;
					}
				}
			} else if (i > e2) while (i <= e1) {
				unmount(c1[i], parentComponent, parentSuspense, true);
				i++;
			}
			else {
				const s1 = i;
				const s2 = i;
				const keyToNewIndexMap = /* @__PURE__ */ new Map();
				for (i = s2; i <= e2; i++) {
					const nextChild = c2[i] = optimized ? cloneIfMounted(c2[i]) : normalizeVNode(c2[i]);
					if (nextChild.key != null) keyToNewIndexMap.set(nextChild.key, i);
				}
				let j;
				let patched = 0;
				const toBePatched = e2 - s2 + 1;
				let moved = false;
				let maxNewIndexSoFar = 0;
				const newIndexToOldIndexMap = new Array(toBePatched);
				for (i = 0; i < toBePatched; i++) newIndexToOldIndexMap[i] = 0;
				for (i = s1; i <= e1; i++) {
					const prevChild = c1[i];
					if (patched >= toBePatched) {
						unmount(prevChild, parentComponent, parentSuspense, true);
						continue;
					}
					let newIndex;
					if (prevChild.key != null) newIndex = keyToNewIndexMap.get(prevChild.key);
					else for (j = s2; j <= e2; j++) if (newIndexToOldIndexMap[j - s2] === 0 && isSameVNodeType(prevChild, c2[j])) {
						newIndex = j;
						break;
					}
					if (newIndex === void 0) unmount(prevChild, parentComponent, parentSuspense, true);
					else {
						newIndexToOldIndexMap[newIndex - s2] = i + 1;
						if (newIndex >= maxNewIndexSoFar) maxNewIndexSoFar = newIndex;
						else moved = true;
						patch(prevChild, c2[newIndex], container, null, parentComponent, parentSuspense, namespace, slotScopeIds, optimized);
						patched++;
					}
				}
				const increasingNewIndexSequence = moved ? getSequence(newIndexToOldIndexMap) : EMPTY_ARR;
				j = increasingNewIndexSequence.length - 1;
				for (i = toBePatched - 1; i >= 0; i--) {
					const nextIndex = s2 + i;
					const nextChild = c2[nextIndex];
					const anchorVNode = c2[nextIndex + 1];
					const anchor = nextIndex + 1 < l2 ? anchorVNode.el || resolveAsyncComponentPlaceholder(anchorVNode) : parentAnchor;
					if (newIndexToOldIndexMap[i] === 0) patch(null, nextChild, container, anchor, parentComponent, parentSuspense, namespace, slotScopeIds, optimized);
					else if (moved) {
						if (j < 0 || i !== increasingNewIndexSequence[j]) move(nextChild, container, anchor, 2);
						else j--;
					}
				}
			}
		};
		const move = (vnode, container, anchor, moveType, parentSuspense = null) => {
			const { el, type, transition, children, shapeFlag } = vnode;
			if (shapeFlag & 6) {
				move(vnode.component.subTree, container, anchor, moveType);
				return;
			}
			if (shapeFlag & 128) {
				vnode.suspense.move(container, anchor, moveType);
				return;
			}
			if (shapeFlag & 64) {
				type.move(vnode, container, anchor, internals);
				return;
			}
			if (type === Fragment) {
				hostInsert(el, container, anchor);
				for (let i = 0; i < children.length; i++) move(children[i], container, anchor, moveType);
				hostInsert(vnode.anchor, container, anchor);
				return;
			}
			if (type === Static) {
				moveStaticNode(vnode, container, anchor);
				return;
			}
			if (moveType !== 2 && shapeFlag & 1 && transition) {
				if (moveType === 0) {
					if (transition.persisted && !el[leaveCbKey]) hostInsert(el, container, anchor);
					else {
						transition.beforeEnter(el);
						hostInsert(el, container, anchor);
						queuePostRenderEffect(() => transition.enter(el), parentSuspense);
					}
				} else {
					const { leave, delayLeave, afterLeave } = transition;
					const remove2 = () => {
						if (vnode.ctx.isUnmounted) hostRemove(el);
						else hostInsert(el, container, anchor);
					};
					const performLeave = () => {
						const wasLeaving = el._isLeaving || !!el[leaveCbKey];
						if (el._isLeaving) el[leaveCbKey](true);
						if (transition.persisted && !wasLeaving) remove2();
						else leave(el, () => {
							remove2();
							afterLeave && afterLeave();
						});
					};
					if (delayLeave) delayLeave(el, remove2, performLeave);
					else performLeave();
				}
			} else hostInsert(el, container, anchor);
		};
		const unmount = (vnode, parentComponent, parentSuspense, doRemove = false, optimized = false) => {
			const { type, props, ref, children, dynamicChildren, shapeFlag, patchFlag, dirs, cacheIndex, memo } = vnode;
			if (patchFlag === -2 || dynamicChildren && dynamicChildren.hasOnce) optimized = false;
			if (ref != null) {
				pauseTracking();
				setRef(ref, null, parentSuspense, vnode, true);
				resetTracking();
			}
			if (cacheIndex != null && (!vnode.ctx || vnode.ctx === parentComponent)) parentComponent.renderCache[cacheIndex] = void 0;
			if (shapeFlag & 256 && parentComponent.ctx.deactivate(vnode)) return;
			const shouldInvokeDirs = shapeFlag & 1 && dirs;
			const shouldInvokeVnodeHook = !isAsyncWrapper(vnode);
			let vnodeHook;
			if (shouldInvokeVnodeHook && (vnodeHook = props && props.onVnodeBeforeUnmount)) invokeVNodeHook(vnodeHook, parentComponent, vnode);
			if (shapeFlag & 6) unmountComponent(vnode.component, parentSuspense, doRemove);
			else {
				if (shapeFlag & 128) {
					vnode.suspense.unmount(parentSuspense, doRemove);
					return;
				}
				if (shouldInvokeDirs) invokeDirectiveHook(vnode, null, parentComponent, "beforeUnmount");
				if (shapeFlag & 64) vnode.type.remove(vnode, parentComponent, parentSuspense, internals, doRemove);
				else if (dynamicChildren && !dynamicChildren.hasOnce && (type !== Fragment || patchFlag > 0 && patchFlag & 64)) unmountChildren(dynamicChildren, parentComponent, parentSuspense, false, true);
				else if (type === Fragment && patchFlag & 384 || !optimized && shapeFlag & 16) unmountChildren(children, parentComponent, parentSuspense);
				if (doRemove) remove(vnode);
			}
			const shouldInvalidateMemo = memo != null && cacheIndex == null;
			if (shouldInvokeVnodeHook && (vnodeHook = props && props.onVnodeUnmounted) || shouldInvokeDirs || shouldInvalidateMemo) queuePostRenderEffect(() => {
				vnodeHook && invokeVNodeHook(vnodeHook, parentComponent, vnode);
				shouldInvokeDirs && invokeDirectiveHook(vnode, null, parentComponent, "unmounted");
				if (shouldInvalidateMemo) vnode.el = null;
			}, parentSuspense);
		};
		const remove = (vnode) => {
			const { type, el, anchor, transition } = vnode;
			const isFragment = type === Fragment;
			if (isFragment && !transition) {
				removeFragment(el, anchor);
				return;
			}
			if (type === Static) {
				removeStaticNode(vnode);
				if (transition && !transition.persisted && transition.afterLeave) transition.afterLeave();
				return;
			}
			const leavingNode = isFragment ? getTransitionRoot(vnode) : vnode;
			const performRemove = () => {
				if (isFragment) {
					if (hostParentNode(el)) removeFragment(el, anchor);
				} else hostRemove(el);
				if (transition && !transition.persisted && transition.afterLeave) transition.afterLeave();
			};
			if (leavingNode && leavingNode.shapeFlag & 1 && transition && !transition.persisted) {
				const { leave, delayLeave } = transition;
				const leavingEl = leavingNode.el;
				const performLeave = () => leave(leavingEl, performRemove);
				if (delayLeave) delayLeave(leavingEl, performRemove, performLeave);
				else performLeave();
			} else performRemove();
		};
		const removeFragment = (cur, end) => {
			let next;
			while (cur !== end) {
				next = hostNextSibling(cur);
				hostRemove(cur);
				cur = next;
			}
			hostRemove(end);
		};
		const unmountComponent = (instance, parentSuspense, doRemove) => {
			const { bum, scope, job, subTree, um, m, a } = instance;
			invalidateMount(m);
			invalidateMount(a);
			if (bum) invokeArrayFns(bum);
			scope.stop();
			if (job) {
				job.flags |= 8;
				unmount(subTree, instance, parentSuspense, doRemove);
			} else if (subTree) {
				subTree.transition = instance.vnode.transition;
				unmount(subTree, instance, parentSuspense, doRemove);
			}
			if (um) queuePostRenderEffect(um, parentSuspense);
			const markUnmounted = () => {
				instance.isUnmounted = true;
			};
			markUnmounted.flags = 16;
			queuePostRenderEffect(markUnmounted, parentSuspense);
		};
		const unmountChildren = (children, parentComponent, parentSuspense, doRemove = false, optimized = false, start = 0) => {
			for (let i = start; i < children.length; i++) unmount(children[i], parentComponent, parentSuspense, doRemove, optimized);
		};
		const getNextHostNode = (vnode) => {
			if (vnode.shapeFlag & 6) return getNextHostNode(vnode.component.subTree);
			if (vnode.shapeFlag & 128) return vnode.suspense.next();
			const el = hostNextSibling(vnode.anchor || vnode.el);
			const teleportEnd = el && el[TeleportEndKey];
			return teleportEnd ? hostNextSibling(teleportEnd) : el;
		};
		const render = (vnode, container, namespace) => {
			flushOnAppMount(() => {
				if (vnode == null) {
					if (container._vnode) unmount(container._vnode, null, null, true);
				} else patch(container._vnode || null, vnode, container, null, null, null, namespace);
				container._vnode = vnode;
			}, vnode && container._vnode ? void 0 : vnode && vnode.component ? vnode.component.uid : getNextUid());
		};
		const internals = {
			p: patch,
			um: unmount,
			m: move,
			r: remove,
			mt: mountComponent,
			mc: mountChildren,
			pc: patchChildren,
			pbc: patchBlockChildren,
			n: getNextHostNode,
			o: options
		};
		let hydrate;
		let hydrateNode;
		if (createHydrationFns) [hydrate, hydrateNode] = createHydrationFns(internals);
		return {
			render,
			hydrate,
			createApp: createAppAPI(render, hydrate)
		};
	}
	function resolveChildrenNamespace({ type, props }, currentNamespace) {
		return currentNamespace === "svg" && type === "foreignObject" || currentNamespace === "mathml" && type === "annotation-xml" && props && props.encoding && props.encoding.includes("html") ? void 0 : currentNamespace;
	}
	function toggleRecurse({ effect, job }, allowed) {
		if (allowed) {
			effect.flags |= 32;
			job.flags |= 4;
		} else {
			effect.flags &= -33;
			job.flags &= -5;
		}
	}
	function needTransition(parentSuspense, transition) {
		return (!parentSuspense || parentSuspense && !parentSuspense.pendingBranch) && transition && !transition.persisted;
	}
	function traverseStaticChildren(n1, n2, shallow = false) {
		const ch1 = n1.children;
		const ch2 = n2.children;
		if (isArray(ch1) && isArray(ch2)) for (let i = 0; i < ch1.length; i++) {
			const c1 = ch1[i];
			let c2 = ch2[i];
			if (c2.shapeFlag & 1 && !c2.dynamicChildren) {
				if (c2.patchFlag <= 0 || c2.patchFlag === 32) {
					c2 = ch2[i] = cloneIfMounted(ch2[i]);
					c2.el = c1.el;
				}
				if (!shallow && c2.patchFlag !== -2) traverseStaticChildren(c1, c2);
			}
			if (c2.type === Text) {
				if (c2.patchFlag === -1) c2 = ch2[i] = cloneIfMounted(c2);
				c2.el = c1.el;
			}
			if (c2.type === Comment && !c2.el) c2.el = c1.el;
		}
	}
	function getSequence(arr) {
		const p = arr.slice();
		const result = [0];
		let i, j, u, v, c;
		const len = arr.length;
		for (i = 0; i < len; i++) {
			const arrI = arr[i];
			if (arrI !== 0) {
				j = result[result.length - 1];
				if (arr[j] < arrI) {
					p[i] = j;
					result.push(i);
					continue;
				}
				u = 0;
				v = result.length - 1;
				while (u < v) {
					c = u + v >> 1;
					if (arr[result[c]] < arrI) u = c + 1;
					else v = c;
				}
				if (arrI < arr[result[u]]) {
					if (u > 0) p[i] = result[u - 1];
					result[u] = i;
				}
			}
		}
		u = result.length;
		v = result[u - 1];
		while (u-- > 0) {
			result[u] = v;
			v = p[v];
		}
		return result;
	}
	function locateUnresolvedAsyncRoot(instance) {
		const subComponent = instance.subTree.component;
		if (subComponent) {
			if (subComponent.asyncDep && !subComponent.asyncResolved) return subComponent;
			else return locateUnresolvedAsyncRoot(subComponent);
		}
	}
	function invalidateMount(hooks) {
		if (hooks) for (let i = 0; i < hooks.length; i++) hooks[i].flags |= 8;
	}
	function resolveAsyncComponentPlaceholder(anchorVnode) {
		if (anchorVnode.placeholder) return anchorVnode.placeholder;
		const instance = anchorVnode.component;
		if (instance) return resolveAsyncComponentPlaceholder(instance.subTree);
		const suspense = anchorVnode.suspense;
		if (suspense && suspense.activeBranch) return resolveAsyncComponentPlaceholder(suspense.activeBranch);
		return null;
	}
	var isSuspense = (type) => type.__isSuspense;
	var deferredEnterKey = /* @__PURE__ */ Symbol("_deferredEnter");
	function queueEffectWithSuspense(fn, suspense) {
		if (suspense && suspense.pendingBranch) {
			if (isArray(fn)) suspense.effects.push(...fn);
			else suspense.effects.push(fn);
		} else queuePostFlushCb(fn);
	}
	var Fragment = /* @__PURE__ */ Symbol.for("v-fgt");
	var Text = /* @__PURE__ */ Symbol.for("v-txt");
	var Comment = /* @__PURE__ */ Symbol.for("v-cmt");
	var Static = /* @__PURE__ */ Symbol.for("v-stc");
	var blockStack = [];
	var currentBlock = null;
	function openBlock(disableTracking = false) {
		blockStack.push(currentBlock = disableTracking ? null : []);
	}
	function closeBlock() {
		blockStack.pop();
		currentBlock = blockStack[blockStack.length - 1] || null;
	}
	var isBlockTreeEnabled = 1;
	function setBlockTracking(value, inVOnce = false) {
		isBlockTreeEnabled += value;
		if (value < 0 && currentBlock && inVOnce) currentBlock.hasOnce = true;
	}
	function setupBlock(vnode) {
		vnode.dynamicChildren = isBlockTreeEnabled > 0 ? currentBlock || EMPTY_ARR : null;
		closeBlock();
		if (isBlockTreeEnabled > 0 && currentBlock) currentBlock.push(vnode);
		return vnode;
	}
	function createElementBlock(type, props, children, patchFlag, dynamicProps, shapeFlag) {
		return setupBlock(createBaseVNode(type, props, children, patchFlag, dynamicProps, shapeFlag, true));
	}
	function createBlock(type, props, children, patchFlag, dynamicProps) {
		return setupBlock(createVNode(type, props, children, patchFlag, dynamicProps, true));
	}
	function isVNode(value) {
		return value ? value.__v_isVNode === true : false;
	}
	function isSameVNodeType(n1, n2) {
		return n1.type === n2.type && n1.key === n2.key;
	}
	var normalizeKey = ({ key }) => key != null ? key : null;
	var normalizeRef = ({ ref, ref_key, ref_for }) => {
		if (typeof ref === "number") ref = "" + ref;
		return ref != null ? isString(ref) || /* @__PURE__ */ isRef(ref) || isFunction(ref) ? {
			i: currentRenderingInstance,
			r: ref,
			k: ref_key,
			f: !!ref_for
		} : ref : null;
	};
	function createBaseVNode(type, props = null, children = null, patchFlag = 0, dynamicProps = null, shapeFlag = type === Fragment ? 0 : 1, isBlockNode = false, needFullChildrenNormalization = false) {
		const vnode = {
			__v_isVNode: true,
			__v_skip: true,
			type,
			props,
			key: props && normalizeKey(props),
			ref: props && normalizeRef(props),
			scopeId: currentScopeId,
			slotScopeIds: null,
			children,
			component: null,
			suspense: null,
			ssContent: null,
			ssFallback: null,
			dirs: null,
			transition: null,
			el: null,
			anchor: null,
			target: null,
			targetStart: null,
			targetAnchor: null,
			staticCount: 0,
			shapeFlag,
			patchFlag,
			dynamicProps,
			dynamicChildren: null,
			appContext: null,
			ctx: currentRenderingInstance
		};
		if (needFullChildrenNormalization) {
			normalizeChildren(vnode, children);
			if (shapeFlag & 128) type.normalize(vnode);
		} else if (children) vnode.shapeFlag |= isString(children) ? 8 : 16;
		if (isBlockTreeEnabled > 0 && !isBlockNode && currentBlock && (vnode.patchFlag > 0 || shapeFlag & 6) && vnode.patchFlag !== 32) currentBlock.push(vnode);
		return vnode;
	}
	var createVNode = _createVNode;
	function _createVNode(type, props = null, children = null, patchFlag = 0, dynamicProps = null, isBlockNode = false) {
		if (!type || type === NULL_DYNAMIC_COMPONENT) type = Comment;
		if (isVNode(type)) {
			const cloned = cloneVNode(type, props, true);
			if (children) normalizeChildren(cloned, children);
			if (isBlockTreeEnabled > 0 && !isBlockNode && currentBlock) {
				if (cloned.shapeFlag & 6) currentBlock[currentBlock.indexOf(type)] = cloned;
				else currentBlock.push(cloned);
			}
			cloned.patchFlag = -2;
			return cloned;
		}
		if (isClassComponent(type)) type = type.__vccOpts;
		if (props) {
			props = guardReactiveProps(props);
			let { class: klass, style } = props;
			if (klass && !isString(klass)) props.class = normalizeClass(klass);
			if (isObject(style)) {
				if (/* @__PURE__ */ isProxy(style) && !isArray(style)) style = extend({}, style);
				props.style = normalizeStyle(style);
			}
		}
		const shapeFlag = isString(type) ? 1 : isSuspense(type) ? 128 : isTeleport(type) ? 64 : isObject(type) ? 4 : isFunction(type) ? 2 : 0;
		return createBaseVNode(type, props, children, patchFlag, dynamicProps, shapeFlag, isBlockNode, true);
	}
	function guardReactiveProps(props) {
		if (!props) return null;
		if (/* @__PURE__ */ isProxy(props)) return extend({}, props);
		return isInternalObject(props) ? extend({}, props[rawAttrsKey] || props) : props;
	}
	function cloneVNode(vnode, extraProps, mergeRef = false, cloneTransition = false) {
		const { props, ref, patchFlag, children, transition } = vnode;
		const mergedProps = extraProps ? mergeProps(props || {}, extraProps) : props;
		const cloned = {
			__v_isVNode: true,
			__v_skip: true,
			type: vnode.type,
			props: mergedProps,
			key: mergedProps && normalizeKey(mergedProps),
			ref: extraProps && extraProps.ref ? mergeRef && ref ? isArray(ref) ? ref.concat(normalizeRef(extraProps)) : [ref, normalizeRef(extraProps)] : normalizeRef(extraProps) : ref,
			scopeId: vnode.scopeId,
			slotScopeIds: vnode.slotScopeIds,
			children,
			target: vnode.target,
			targetStart: vnode.targetStart,
			targetAnchor: vnode.targetAnchor,
			staticCount: vnode.staticCount,
			shapeFlag: vnode.shapeFlag,
			patchFlag: extraProps && vnode.type !== Fragment ? patchFlag === -1 ? 16 : patchFlag | 16 : patchFlag,
			dynamicProps: vnode.dynamicProps,
			dynamicChildren: vnode.dynamicChildren,
			appContext: vnode.appContext,
			dirs: vnode.dirs,
			transition,
			component: vnode.component,
			suspense: vnode.suspense,
			ssContent: vnode.ssContent && cloneVNode(vnode.ssContent),
			ssFallback: vnode.ssFallback && cloneVNode(vnode.ssFallback),
			placeholder: vnode.placeholder,
			el: vnode.el,
			anchor: vnode.anchor,
			ctx: vnode.ctx,
			ce: vnode.ce,
			cacheIndex: vnode.cacheIndex
		};
		if (transition && cloneTransition) setTransitionHooks(cloned, transition.clone(cloned));
		return cloned;
	}
	function createTextVNode(text = " ", flag = 0) {
		return createVNode(Text, null, text, flag);
	}
	function createStaticVNode(content, numberOfNodes) {
		const vnode = createVNode(Static, null, content);
		vnode.staticCount = numberOfNodes;
		return vnode;
	}
	function createCommentVNode(text = "", asBlock = false) {
		return asBlock ? (openBlock(), createBlock(Comment, null, text)) : createVNode(Comment, null, text);
	}
	function normalizeVNode(child) {
		if (child == null || typeof child === "boolean") return createVNode(Comment);
		else if (isArray(child)) return createVNode(Fragment, null, child.slice());
		else if (isVNode(child)) return cloneIfMounted(child);
		else return createVNode(Text, null, String(child));
	}
	function cloneIfMounted(child) {
		return child.el === null && child.patchFlag !== -1 || child.memo ? child : cloneVNode(child);
	}
	function normalizeChildren(vnode, children) {
		let type = 0;
		const { shapeFlag } = vnode;
		if (children == null) children = null;
		else if (isArray(children)) type = 16;
		else if (typeof children === "object") {
			if (shapeFlag & 65) {
				const slot = children.default;
				if (slot) {
					slot._c && (slot._d = false);
					normalizeChildren(vnode, slot());
					slot._c && (slot._d = true);
				}
				return;
			} else {
				type = 32;
				const slotFlag = children._;
				if (!slotFlag && !isInternalObject(children)) children._ctx = currentRenderingInstance;
				else if (slotFlag === 3 && currentRenderingInstance) {
					if (currentRenderingInstance.slots._ === 1) children._ = 1;
					else {
						children._ = 2;
						vnode.patchFlag |= 1024;
					}
				}
			}
		} else if (isFunction(children)) {
			if (shapeFlag & 65) {
				normalizeChildren(vnode, { default: children });
				return;
			}
			children = {
				default: children,
				_ctx: currentRenderingInstance
			};
			type = 32;
		} else {
			children = String(children);
			if (shapeFlag & 64) {
				type = 16;
				children = [createTextVNode(children)];
			} else type = 8;
		}
		vnode.children = children;
		vnode.shapeFlag |= type;
	}
	function mergeProps(...args) {
		const ret = {};
		for (let i = 0; i < args.length; i++) {
			const toMerge = args[i];
			for (const key in toMerge) if (key === "class") {
				if (ret.class !== toMerge.class) ret.class = normalizeClass([ret.class, toMerge.class]);
			} else if (key === "style") ret.style = normalizeStyle([ret.style, toMerge.style]);
			else if (isOn(key)) {
				const existing = ret[key];
				const incoming = toMerge[key];
				if (incoming && existing !== incoming && !(isArray(existing) && existing.includes(incoming))) ret[key] = existing ? [].concat(existing, incoming) : incoming;
				else if (incoming == null && existing == null && !isModelListener(key)) ret[key] = incoming;
			} else if (key !== "") ret[key] = toMerge[key];
		}
		return ret;
	}
	function invokeVNodeHook(hook, instance, vnode, prevVNode = null) {
		callWithAsyncErrorHandling(hook, instance, 7, [vnode, prevVNode]);
	}
	var emptyAppContext = /* @__PURE__ */ createAppContext();
	var uid = 0;
	function getNextUid() {
		return uid;
	}
	function createComponentInstance(vnode, parent, suspense) {
		const type = vnode.type;
		const appContext = (parent ? parent.appContext : vnode.appContext) || emptyAppContext;
		const instance = {
			uid: uid++,
			vnode,
			type,
			parent,
			appContext,
			root: null,
			next: null,
			subTree: null,
			effect: null,
			update: null,
			job: null,
			scope: new EffectScope(true),
			render: null,
			proxy: null,
			exposed: null,
			exposeProxy: null,
			withProxy: null,
			provides: parent ? parent.provides : Object.create(appContext.provides),
			ids: parent ? parent.ids : [
				"",
				0,
				0
			],
			accessCache: null,
			renderCache: [],
			components: null,
			directives: null,
			propsOptions: normalizePropsOptions(type, appContext),
			emitsOptions: normalizeEmitsOptions(type, appContext),
			emit: null,
			emitted: null,
			propsDefaults: EMPTY_OBJ,
			inheritAttrs: type.inheritAttrs,
			ctx: EMPTY_OBJ,
			data: EMPTY_OBJ,
			props: EMPTY_OBJ,
			attrs: EMPTY_OBJ,
			slots: EMPTY_OBJ,
			refs: EMPTY_OBJ,
			setupState: EMPTY_OBJ,
			setupContext: null,
			suspense,
			suspenseId: suspense ? suspense.pendingId : 0,
			asyncDep: null,
			asyncResolved: false,
			isMounted: false,
			isUnmounted: false,
			isDeactivated: false,
			bc: null,
			c: null,
			bm: null,
			m: null,
			bu: null,
			u: null,
			um: null,
			bum: null,
			da: null,
			a: null,
			rtg: null,
			rtc: null,
			ec: null,
			sp: null
		};
		instance.ctx = { _: instance };
		instance.root = parent ? parent.root : instance;
		instance.emit = emit.bind(null, instance);
		if (vnode.ce) vnode.ce(instance);
		return instance;
	}
	var currentInstance = null;
	var getCurrentInstance = () => currentInstance || currentRenderingInstance;
	var internalSetCurrentInstance;
	var setInSSRSetupState;
	{
		const g = getGlobalThis();
		const registerGlobalSetter = (key, setter) => {
			let setters;
			if (!(setters = g[key])) setters = g[key] = [];
			setters.push(setter);
			return (v) => {
				if (setters.length > 1) setters.forEach((set) => set(v));
				else setters[0](v);
			};
		};
		internalSetCurrentInstance = registerGlobalSetter(`__VUE_INSTANCE_SETTERS__`, (v) => currentInstance = v);
		setInSSRSetupState = registerGlobalSetter(`__VUE_SSR_SETTERS__`, (v) => isInSSRComponentSetup = v);
	}
	var setCurrentInstance = (instance) => {
		const prev = currentInstance;
		internalSetCurrentInstance(instance);
		instance.scope.on();
		return () => {
			instance.scope.off();
			internalSetCurrentInstance(prev);
		};
	};
	var unsetCurrentInstance = () => {
		currentInstance && currentInstance.scope.off();
		internalSetCurrentInstance(null);
	};
	function isStatefulComponent(instance) {
		return instance.vnode.shapeFlag & 4;
	}
	var isInSSRComponentSetup = false;
	function setupComponent(instance, isSSR = false, optimized = false) {
		isSSR && setInSSRSetupState(isSSR);
		const { props, children } = instance.vnode;
		const isStateful = isStatefulComponent(instance);
		initProps(instance, props, isStateful, isSSR);
		initSlots(instance, children, optimized || isSSR);
		const setupResult = isStateful ? setupStatefulComponent(instance, isSSR) : void 0;
		isSSR && setInSSRSetupState(false);
		return setupResult;
	}
	function setupStatefulComponent(instance, isSSR) {
		const Component = instance.type;
		instance.accessCache = /* @__PURE__ */ Object.create(null);
		instance.proxy = new Proxy(instance.ctx, PublicInstanceProxyHandlers);
		const { setup } = Component;
		if (setup) {
			pauseTracking();
			const setupContext = instance.setupContext = setup.length > 1 ? createSetupContext(instance) : null;
			const reset = setCurrentInstance(instance);
			const setupResult = callWithErrorHandling(setup, instance, 0, [instance.props, setupContext]);
			const isAsyncSetup = isPromise(setupResult);
			resetTracking();
			reset();
			if ((isAsyncSetup || instance.sp) && !isAsyncWrapper(instance)) markAsyncBoundary(instance);
			if (isAsyncSetup) {
				setupResult.then(unsetCurrentInstance, unsetCurrentInstance);
				if (isSSR) return setupResult.then((resolvedResult) => {
					setInSSRSetupState(true);
					try {
						handleSetupResult(instance, resolvedResult, isSSR);
					} finally {
						setInSSRSetupState(false);
					}
				}).catch((e) => {
					handleError(e, instance, 0, void 0, true);
					instance.ssrRender = (_, push) => push("<!---->");
				});
				else instance.asyncDep = setupResult;
			} else handleSetupResult(instance, setupResult, isSSR);
		} else finishComponentSetup(instance, isSSR);
	}
	function handleSetupResult(instance, setupResult, isSSR) {
		if (isFunction(setupResult)) {
			if (instance.type.__ssrInlineRender) instance.ssrRender = setupResult;
			else instance.render = setupResult;
		} else if (isObject(setupResult)) instance.setupState = proxyRefs(setupResult);
		finishComponentSetup(instance, isSSR);
	}
	var compile;
	var installWithProxy;
	function finishComponentSetup(instance, isSSR, skipOptions) {
		const Component = instance.type;
		if (!instance.render) {
			if (!isSSR && compile && !Component.render) {
				const template = Component.template || resolveMergedOptions(instance).template;
				if (template) {
					const { isCustomElement, compilerOptions } = instance.appContext.config;
					const { delimiters, compilerOptions: componentCompilerOptions } = Component;
					Component.render = compile(template, extend(extend({
						isCustomElement,
						delimiters
					}, compilerOptions), componentCompilerOptions));
				}
			}
			instance.render = Component.render || NOOP;
			if (installWithProxy) installWithProxy(instance);
		}
		{
			const reset = setCurrentInstance(instance);
			pauseTracking();
			try {
				applyOptions(instance);
			} finally {
				resetTracking();
				reset();
			}
		}
	}
	var rawAttrsKey = /* @__PURE__ */ Symbol();
	var attrsProxyHandlers = { get(target, key) {
		track(target, "get", "");
		return key === rawAttrsKey ? target : target[key];
	} };
	function createSetupContext(instance) {
		const expose = (exposed) => {
			instance.exposed = exposed || {};
		};
		return {
			attrs: new Proxy(instance.attrs, attrsProxyHandlers),
			slots: instance.slots,
			emit: instance.emit,
			expose
		};
	}
	function getComponentPublicInstance(instance) {
		if (instance.exposed) return instance.exposeProxy || (instance.exposeProxy = new Proxy(proxyRefs(markRaw(instance.exposed)), {
			get(target, key) {
				if (key in target) return target[key];
				else if (key in publicPropertiesMap) return publicPropertiesMap[key](instance);
			},
			has(target, key) {
				return key in target || key in publicPropertiesMap;
			}
		}));
		else return instance.proxy;
	}
	function getComponentName(Component, includeInferred = true) {
		return isFunction(Component) ? Component.displayName || Component.name : Component.name || includeInferred && Component.__name;
	}
	function isClassComponent(value) {
		return isFunction(value) && "__vccOpts" in value;
	}
	var computed = (getterOrOptions, debugOptions) => {
		return /* @__PURE__ */ computed$1(getterOrOptions, debugOptions, isInSSRComponentSetup);
	};
	var version = "3.5.46";
	// ../../上位机开发/python/普通版/frontend/node_modules/@vue/runtime-dom/dist/runtime-dom.esm-bundler.js
	/**
	* @vue/runtime-dom v3.5.46
	* (c) 2018-present Yuxi (Evan) You and Vue contributors
	* @license MIT
	**/
	var policy = void 0;
	var tt = typeof window !== "undefined" && window.trustedTypes;
	if (tt) try {
		policy = /* @__PURE__ */ tt.createPolicy("vue", { createHTML: (val) => val });
	} catch (e) {}
	var unsafeToTrustedHTML = policy ? (val) => policy.createHTML(val) : (val) => val;
	var svgNS = "http://www.w3.org/2000/svg";
	var mathmlNS = "http://www.w3.org/1998/Math/MathML";
	var doc = typeof document !== "undefined" ? document : null;
	var templateContainer = doc && /* @__PURE__ */ doc.createElement("template");
	var nodeOps = {
		insert: (child, parent, anchor) => {
			parent.insertBefore(child, anchor || null);
		},
		remove: (child) => {
			const parent = child.parentNode;
			if (parent) parent.removeChild(child);
		},
		createElement: (tag, namespace, is, props) => {
			const el = namespace === "svg" ? doc.createElementNS(svgNS, tag) : namespace === "mathml" ? doc.createElementNS(mathmlNS, tag) : is ? doc.createElement(tag, { is }) : doc.createElement(tag);
			if (tag === "select" && props && props.multiple != null) el.setAttribute("multiple", props.multiple);
			return el;
		},
		createText: (text) => doc.createTextNode(text),
		createComment: (text) => doc.createComment(text),
		setText: (node, text) => {
			node.nodeValue = text;
		},
		setElementText: (el, text) => {
			el.textContent = text;
		},
		parentNode: (node) => node.parentNode,
		nextSibling: (node) => node.nextSibling,
		querySelector: (selector) => doc.querySelector(selector),
		setScopeId(el, id) {
			el.setAttribute(id, "");
		},
		insertStaticContent(content, parent, anchor, namespace, start, end) {
			const before = anchor ? anchor.previousSibling : parent.lastChild;
			if (start && (start === end || start.nextSibling)) while (true) {
				parent.insertBefore(start.cloneNode(true), anchor);
				if (start === end || !(start = start.nextSibling)) break;
			}
			else {
				templateContainer.innerHTML = unsafeToTrustedHTML(namespace === "svg" ? `<svg>${content}</svg>` : namespace === "mathml" ? `<math>${content}</math>` : content);
				const template = templateContainer.content;
				if (namespace === "svg" || namespace === "mathml") {
					const wrapper = template.firstChild;
					while (wrapper.firstChild) template.appendChild(wrapper.firstChild);
					template.removeChild(wrapper);
				}
				parent.insertBefore(template, anchor);
			}
			return [before ? before.nextSibling : parent.firstChild, anchor ? anchor.previousSibling : parent.lastChild];
		}
	};
	var vtcKey = /* @__PURE__ */ Symbol("_vtc");
	function patchClass(el, value, isSVG) {
		const transitionClasses = el[vtcKey];
		if (transitionClasses) value = (value ? [value, ...transitionClasses] : [...transitionClasses]).join(" ");
		if (value == null) el.removeAttribute("class");
		else if (isSVG) el.setAttribute("class", value);
		else el.className = value;
	}
	var vShowOriginalDisplay = /* @__PURE__ */ Symbol("_vod");
	var vShowHidden = /* @__PURE__ */ Symbol("_vsh");
	var CSS_VAR_TEXT = /* @__PURE__ */ Symbol("");
	var displayRE = /(?:^|;)\s*display\s*:/;
	function patchStyle(el, prev, next) {
		const style = el.style;
		const isCssString = isString(next);
		let hasControlledDisplay = false;
		if (next && !isCssString) {
			if (prev) {
				if (!isString(prev)) {
					for (const key in prev) if (next[key] == null) setStyle(style, key, "");
				} else for (const prevStyle of prev.split(";")) {
					const key = prevStyle.slice(0, prevStyle.indexOf(":")).trim();
					if (next[key] == null) setStyle(style, key, "");
				}
			}
			for (const key in next) {
				if (key === "display") hasControlledDisplay = true;
				const value = next[key];
				if (value != null) {
					if (!shouldPreserveTextareaResizeStyle(el, key, !isString(prev) && prev ? prev[key] : void 0, value)) setStyle(style, key, value);
				} else setStyle(style, key, "");
			}
		} else if (isCssString) {
			if (prev !== next) {
				const cssVarText = style[CSS_VAR_TEXT];
				if (cssVarText) next += ";" + cssVarText;
				style.cssText = next;
				hasControlledDisplay = displayRE.test(next);
			}
		} else if (prev) el.removeAttribute("style");
		if (vShowOriginalDisplay in el) {
			if (!isCssString || prev !== next) el[vShowOriginalDisplay] = hasControlledDisplay ? style.display : "";
			if (el[vShowHidden]) style.display = "none";
		}
	}
	var importantRE = /\s*!important$/;
	function setStyle(style, name, val) {
		if (isArray(val)) val.forEach((v) => setStyle(style, name, v));
		else {
			if (val == null) val = "";
			if (name.startsWith("--")) {
				if (importantRE.test(val)) style.setProperty(name, val.replace(importantRE, ""), "important");
				else style.setProperty(name, val);
			} else {
				const prefixed = autoPrefix(style, name);
				if (importantRE.test(val)) style.setProperty(hyphenate(prefixed), val.replace(importantRE, ""), "important");
				else style[prefixed] = val;
			}
		}
	}
	var prefixes = [
		"Webkit",
		"Moz",
		"ms"
	];
	var prefixCache = {};
	function autoPrefix(style, rawName) {
		const cached = prefixCache[rawName];
		if (cached) return cached;
		let name = camelize(rawName);
		if (name !== "filter" && name in style) return prefixCache[rawName] = name;
		name = capitalize(name);
		for (let i = 0; i < prefixes.length; i++) {
			const prefixed = prefixes[i] + name;
			if (prefixed in style) return prefixCache[rawName] = prefixed;
		}
		return rawName;
	}
	function shouldPreserveTextareaResizeStyle(el, key, prev, next) {
		return el.tagName === "TEXTAREA" && (key === "width" || key === "height") && isString(next) && prev === next;
	}
	var xlinkNS = "http://www.w3.org/1999/xlink";
	function patchAttr(el, key, value, isSVG, instance, isBoolean = isSpecialBooleanAttr(key)) {
		if (isSVG && key.startsWith("xlink:")) {
			if (value == null) el.removeAttributeNS(xlinkNS, key.slice(6, key.length));
			else el.setAttributeNS(xlinkNS, key, value);
		} else if (value == null || isBoolean && !includeBooleanAttr(value)) el.removeAttribute(key);
		else el.setAttribute(key, isBoolean ? "" : isSymbol(value) ? String(value) : value);
	}
	function patchDOMProp(el, key, value, parentComponent, attrName) {
		if (key === "innerHTML" || key === "textContent") {
			if (value != null) el[key] = key === "innerHTML" ? unsafeToTrustedHTML(value) : value;
			return;
		}
		const tag = el.tagName;
		if (key === "value" && tag !== "PROGRESS" && !tag.includes("-")) {
			const oldValue = tag === "OPTION" ? el.getAttribute("value") || "" : el.value;
			const newValue = value == null ? el.type === "checkbox" ? "on" : "" : String(value);
			if (oldValue !== newValue || !("_value" in el)) el.value = newValue;
			if (value == null) el.removeAttribute(key);
			el._value = value;
			return;
		}
		let needRemove = false;
		if (value === "" || value == null) {
			const type = typeof el[key];
			if (type === "boolean") value = includeBooleanAttr(value);
			else if (value == null && type === "string") {
				value = "";
				needRemove = true;
			} else if (type === "number") {
				value = 0;
				needRemove = true;
			}
		}
		try {
			el[key] = value;
		} catch (e) {}
		needRemove && el.removeAttribute(attrName || key);
	}
	function addEventListener(el, event, handler, options) {
		el.addEventListener(event, handler, options);
	}
	function removeEventListener(el, event, handler, options) {
		el.removeEventListener(event, handler, options);
	}
	var veiKey = /* @__PURE__ */ Symbol("_vei");
	function patchEvent(el, rawName, prevValue, nextValue, instance = null) {
		const invokers = el[veiKey] || (el[veiKey] = {});
		const existingInvoker = invokers[rawName];
		if (nextValue && existingInvoker) existingInvoker.value = nextValue;
		else {
			const [name, options] = parseName(rawName);
			if (nextValue) addEventListener(el, name, invokers[rawName] = createInvoker(nextValue, instance), options);
			else if (existingInvoker) {
				removeEventListener(el, name, existingInvoker, options);
				invokers[rawName] = void 0;
			}
		}
	}
	var optionsModifierRE = /(Once|Passive|Capture)$/;
	var optionsModifierEventRE = /^on:?(?:Once|Passive|Capture)$/;
	function parseName(name) {
		let options;
		let m;
		while ((m = name.match(optionsModifierRE)) && !optionsModifierEventRE.test(name)) {
			if (!options) options = {};
			name = name.slice(0, name.length - m[1].length);
			options[m[1].toLowerCase()] = true;
		}
		return [name[2] === ":" ? name.slice(3) : hyphenate(name.slice(2)), options];
	}
	var cachedNow = 0;
	var p = /* @__PURE__ */ Promise.resolve();
	var getNow = () => cachedNow || (p.then(() => cachedNow = 0), cachedNow = Date.now());
	function createInvoker(initialValue, instance) {
		const invoker = (e) => {
			if (!e._vts) e._vts = Date.now();
			else if (e._vts <= invoker.attached) return;
			const value = invoker.value;
			if (isArray(value)) {
				const originalStop = e.stopImmediatePropagation;
				e.stopImmediatePropagation = () => {
					originalStop.call(e);
					e._stopped = true;
				};
				const handlers = value.slice();
				const args = [e];
				for (let i = 0; i < handlers.length; i++) {
					if (e._stopped) break;
					const handler = handlers[i];
					if (handler) callWithAsyncErrorHandling(handler, instance, 5, args);
				}
			} else callWithAsyncErrorHandling(value, instance, 5, [e]);
		};
		invoker.value = initialValue;
		invoker.attached = getNow();
		return invoker;
	}
	var isNativeOn = (key) => key.charCodeAt(0) === 111 && key.charCodeAt(1) === 110 && key.charCodeAt(2) > 96 && key.charCodeAt(2) < 123;
	var patchProp = (el, key, prevValue, nextValue, namespace, parentComponent) => {
		const isSVG = namespace === "svg";
		if (key === "class") patchClass(el, nextValue, isSVG);
		else if (key === "style") patchStyle(el, prevValue, nextValue);
		else if (isOn(key)) {
			if (!isModelListener(key)) patchEvent(el, key, prevValue, nextValue, parentComponent);
		} else if (key[0] === "." ? (key = key.slice(1), true) : key[0] === "^" ? (key = key.slice(1), false) : shouldSetAsProp(el, key, nextValue, isSVG)) {
			patchDOMProp(el, key, nextValue);
			if (!el.tagName.includes("-") && (key === "value" || key === "checked" || key === "selected")) patchAttr(el, key, nextValue, isSVG, parentComponent, key !== "value");
		} else if (el._isVueCE && (shouldSetAsPropForVueCE(el, key) || el._def.__asyncLoader && (/[A-Z]/.test(key) || !isString(nextValue)))) patchDOMProp(el, camelize(key), nextValue, parentComponent, key);
		else {
			if (key === "true-value") el._trueValue = nextValue;
			else if (key === "false-value") el._falseValue = nextValue;
			patchAttr(el, key, nextValue, isSVG);
		}
	};
	function shouldSetAsProp(el, key, value, isSVG) {
		if (isSVG) {
			if (key === "innerHTML" || key === "textContent") return true;
			if (key in el && isNativeOn(key) && isFunction(value)) return true;
			return false;
		}
		if (key === "spellcheck" || key === "draggable" || key === "translate" || key === "autocorrect") return false;
		if (key === "sandbox" && el.tagName === "IFRAME") return false;
		if (key === "form") return false;
		if (key === "list" && el.tagName === "INPUT") return false;
		if (key === "type" && el.tagName === "TEXTAREA") return false;
		if (key === "width" || key === "height") {
			const tag = el.tagName;
			if (tag === "IMG" || tag === "VIDEO" || tag === "CANVAS" || tag === "SOURCE") return false;
		}
		if (isNativeOn(key) && isString(value)) return false;
		return key in el;
	}
	function shouldSetAsPropForVueCE(el, key) {
		const props = el._def.props;
		if (!props) return false;
		const camelKey = camelize(key);
		return Array.isArray(props) ? props.some((prop) => camelize(prop) === camelKey) : Object.keys(props).some((prop) => camelize(prop) === camelKey);
	}
	var getModelAssigner = (vnode) => {
		const fn = vnode.props["onUpdate:modelValue"] || false;
		return isArray(fn) ? (value) => invokeArrayFns(fn, value) : fn;
	};
	function onCompositionStart(e) {
		e.target.composing = true;
	}
	function onCompositionEnd(e) {
		const target = e.target;
		if (target.composing) {
			target.composing = false;
			target.dispatchEvent(new Event("input"));
		}
	}
	var assignKey = /* @__PURE__ */ Symbol("_assign");
	var initialValueKey = /* @__PURE__ */ Symbol("_initialValue");
	function castValue(value, trim, number) {
		if (trim) value = value.trim();
		if (number) value = looseToNumber(value);
		return value;
	}
	var vModelText = {
		created(el, { modifiers: { lazy, trim, number } }, vnode) {
			if (el.parentNode) {
				if (el.type === "text") el[initialValueKey] = el.defaultValue.replace(/[\r\n]/g, "");
				else if (el.type === "textarea") el[initialValueKey] = el.defaultValue.replace(/\r\n?/g, "\n");
			}
			el[assignKey] = getModelAssigner(vnode);
			const castToNumber = number || vnode.props && vnode.props.type === "number";
			addEventListener(el, lazy ? "change" : "input", (e) => {
				if (e.target.composing) return;
				el[assignKey](castValue(el.value, trim, castToNumber));
			});
			if (trim || castToNumber) addEventListener(el, "change", () => {
				el.value = castValue(el.value, trim, castToNumber);
			});
			if (!lazy) {
				addEventListener(el, "compositionstart", onCompositionStart);
				addEventListener(el, "compositionend", onCompositionEnd);
				addEventListener(el, "change", onCompositionEnd);
			}
		},
		mounted(el, { value, modifiers: { trim, number } }) {
			const newValue = value == null ? "" : value;
			const initialValue = el[initialValueKey];
			delete el[initialValueKey];
			if (initialValue !== void 0 && (el.type === "text" || el.type === "textarea") && el.value !== initialValue) el[assignKey](castValue(el.value, trim, number));
			else el.value = newValue;
		},
		beforeUpdate(el, { value, oldValue, modifiers: { lazy, trim, number } }, vnode) {
			el[assignKey] = getModelAssigner(vnode);
			if (el.composing) return;
			const elValue = (number || el.type === "number") && !/^0\d/.test(el.value) ? looseToNumber(el.value) : el.value;
			const newValue = value == null ? "" : value;
			if (elValue === newValue) return;
			const rootNode = el.getRootNode();
			if ((rootNode instanceof Document || rootNode instanceof ShadowRoot) && rootNode.activeElement === el && el.type !== "range") {
				if (lazy && value === oldValue) return;
				if (trim && el.value.trim() === newValue) return;
			}
			el.value = newValue;
		}
	};
	var vModelCheckbox = {
		deep: true,
		created(el, _, vnode) {
			el[assignKey] = getModelAssigner(vnode);
			addEventListener(el, "change", () => {
				const modelValue = el._modelValue;
				const elementValue = getValue(el);
				const checked = el.checked;
				const assign = el[assignKey];
				if (isArray(modelValue)) {
					const index = looseIndexOf(modelValue, elementValue);
					const found = index !== -1;
					if (checked && !found) assign(modelValue.concat(elementValue));
					else if (!checked && found) {
						const filtered = [...modelValue];
						filtered.splice(index, 1);
						assign(filtered);
					}
				} else if (isSet(modelValue)) {
					const cloned = new Set(modelValue);
					if (checked) cloned.add(elementValue);
					else cloned.delete(elementValue);
					assign(cloned);
				} else assign(getCheckboxValue(el, checked));
			});
		},
		mounted: setChecked,
		beforeUpdate(el, binding, vnode) {
			el[assignKey] = getModelAssigner(vnode);
			setChecked(el, binding, vnode);
		}
	};
	function setChecked(el, { value, oldValue }, vnode) {
		el._modelValue = value;
		let checked;
		if (isArray(value)) checked = looseIndexOf(value, vnode.props.value) > -1;
		else if (isSet(value)) checked = value.has(vnode.props.value);
		else {
			if (value === oldValue) return;
			checked = looseEqual(value, getCheckboxValue(el, true));
		}
		if (el.checked !== checked) el.checked = checked;
	}
	var vModelSelect = {
		deep: true,
		created(el, { value, modifiers: { number } }, vnode) {
			el._modelValue = value;
			addEventListener(el, "change", () => {
				const selectedVal = Array.prototype.filter.call(el.options, (o) => o.selected).map((o) => number ? looseToNumber(getValue(o)) : getValue(o));
				const multiple = el.multiple;
				const assignedValue = multiple ? isSet(el._modelValue) ? new Set(selectedVal) : selectedVal : selectedVal[0];
				const pending = el._pendingValue = [multiple, multiple ? isArray(assignedValue) ? selectedVal.slice() : selectedVal : assignedValue];
				try {
					el[assignKey](assignedValue);
				} finally {
					nextTick(() => {
						if (el._pendingValue === pending) el._pendingValue = void 0;
					});
				}
			});
			el[assignKey] = getModelAssigner(vnode);
		},
		mounted(el, { value, modifiers: { number } }) {
			setSelected(el, value, number);
		},
		beforeUpdate(el, { value }, vnode) {
			el._modelValue = value;
			el[assignKey] = getModelAssigner(vnode);
		},
		updated(el, { value, modifiers: { number } }) {
			const pending = el._pendingValue;
			el._pendingValue = void 0;
			if (!pending || pending[0] !== el.multiple || !isSameSelectValue(value, pending[1], pending[0])) setSelected(el, value, number);
		}
	};
	function isSameSelectValue(value, assignedValue, multiple) {
		if (!multiple) return looseEqual(value, assignedValue);
		if (isArray(value)) return looseEqual(value, assignedValue);
		if (isSet(value)) {
			if (value.size !== assignedValue.length) return false;
			for (const item of assignedValue) if (!value.has(item)) return false;
			return true;
		}
		return false;
	}
	function setSelected(el, value, number = false) {
		const isMultiple = el.multiple;
		const isArrayValue = isArray(value);
		if (isMultiple && !isArrayValue && !isSet(value)) return;
		for (let i = 0, l = el.options.length; i < l; i++) {
			const option = el.options[i];
			const optionValue = getValue(option);
			if (isMultiple) {
				if (isArrayValue) {
					const optionType = typeof optionValue;
					if (optionType === "string" || optionType === "number") option.selected = value.some((v) => String(v) === String(optionValue));
					else option.selected = looseIndexOf(value, optionValue) > -1;
				} else option.selected = value.has(optionValue) || number && typeof optionValue === "string" && value.has(looseToNumber(optionValue));
			} else if (looseEqual(getValue(option), value)) {
				if (el.selectedIndex !== i) el.selectedIndex = i;
				return;
			}
		}
		if (!isMultiple && el.selectedIndex !== -1) el.selectedIndex = -1;
	}
	function getValue(el) {
		return "_value" in el ? el._value : el.value;
	}
	function getCheckboxValue(el, checked) {
		const key = checked ? "_trueValue" : "_falseValue";
		return key in el ? el[key] : checked;
	}
	var systemModifiers = [
		"ctrl",
		"shift",
		"alt",
		"meta"
	];
	var modifierGuards = {
		stop: (e) => e.stopPropagation(),
		prevent: (e) => e.preventDefault(),
		self: (e) => e.target !== e.currentTarget,
		ctrl: (e) => !e.ctrlKey,
		shift: (e) => !e.shiftKey,
		alt: (e) => !e.altKey,
		meta: (e) => !e.metaKey,
		left: (e) => "button" in e && e.button !== 0,
		middle: (e) => "button" in e && e.button !== 1,
		right: (e) => "button" in e && e.button !== 2,
		exact: (e, modifiers) => systemModifiers.some((m) => e[`${m}Key`] && !modifiers.includes(m))
	};
	var withModifiers = (fn, modifiers) => {
		if (!fn) return fn;
		const cache = fn._withMods || (fn._withMods = {});
		const cacheKey = modifiers.join(".");
		return cache[cacheKey] || (cache[cacheKey] = ((event, ...args) => {
			for (let i = 0; i < modifiers.length; i++) {
				const guard = modifierGuards[modifiers[i]];
				if (guard && guard(event, modifiers)) return;
			}
			return fn(event, ...args);
		}));
	};
	var keyNames = {
		esc: "escape",
		space: " ",
		up: "arrow-up",
		left: "arrow-left",
		right: "arrow-right",
		down: "arrow-down",
		delete: "backspace"
	};
	var withKeys = (fn, modifiers) => {
		const cache = fn._withKeys || (fn._withKeys = {});
		const cacheKey = modifiers.join(".");
		return cache[cacheKey] || (cache[cacheKey] = ((event) => {
			if (!("key" in event)) return;
			const eventKey = hyphenate(event.key);
			if (modifiers.some((k) => k === eventKey || keyNames[k] === eventKey)) return fn(event);
		}));
	};
	var rendererOptions = /* @__PURE__ */ extend({ patchProp }, nodeOps);
	var renderer;
	function ensureRenderer() {
		return renderer || (renderer = createRenderer(rendererOptions));
	}
	var createApp = ((...args) => {
		const app = ensureRenderer().createApp(...args);
		const { mount } = app;
		app.mount = (containerOrSelector) => {
			const container = normalizeContainer(containerOrSelector);
			if (!container) return;
			const component = app._component;
			if (!isFunction(component) && !component.render && !component.template) component.template = container.innerHTML;
			if (container.nodeType === 1) container.textContent = "";
			const proxy = mount(container, false, resolveRootNamespace(container));
			if (container instanceof Element) {
				container.removeAttribute("v-cloak");
				container.setAttribute("data-v-app", "");
			}
			return proxy;
		};
		return app;
	});
	function resolveRootNamespace(container) {
		if (container instanceof SVGElement) return "svg";
		if (typeof MathMLElement === "function" && container instanceof MathMLElement) return "mathml";
	}
	function normalizeContainer(container) {
		if (isString(container)) return document.querySelector(container);
		return container;
	}
	// ../../test/cs/source/api.js
	var jointLimits = [
		[-170, 170],
		[-75, 90],
		[35, 180],
		[-180, 180],
		[-100, 100],
		[-180, 180]
	];
	var home = [
		0,
		0,
		90,
		0,
		0,
		0
	];
	var taskNames = {
		accepted: "等待执行",
		running: "运行中",
		dwelling: "点位停留",
		paused: "已暂停",
		succeeded: "执行完成",
		failed: "执行失败",
		stopped: "已停止",
		canceled: "已取消",
		interrupted: "中断待核对"
	};
	function newPoint() {
		return {
			joints_deg: [...home],
			hand_action: "none",
			hand_percent: 0,
			speed: 5,
			dwell_ms: 0,
			time_ms: 0,
			kind: "edit",
			note: ""
		};
	}
	// ../../test/cs/source/controls.mjs
	function controlState(status = {}, task = null) {
		const taskActive = Boolean(status.active_task_id);
		const taskState = task?.id === status.active_task_id ? task?.state : null;
		const emergency = status.state === "EMERGENCY_STOP";
		const pending = status.state === "PAUSE_PENDING";
		return {
			emergency,
			pending,
			paused: !emergency && !pending && (status.state === "PAUSED" || taskActive && taskState === "paused"),
			canStop: true,
			canPause: true,
			canResume: true,
			resumeLabel: "恢复运行",
			resumeTitle: emergency ? "核对现场及残留任务后解除急停，不自动重放程序" : pending ? "等待设备确认已暂停" : "继续已暂停的动作或任务"
		};
	}
	function robotStateName(status = {}, task = null) {
		if (!status.connected) return "设备离线";
		if (status.state === "EMERGENCY_STOP") return "急停锁定";
		if (status.fault && !["none", "unknown"].includes(status.fault)) return "设备故障";
		if (status.requires_review) return "结果待核对";
		const control = controlState(status, task);
		if (control.pending) return "暂停请求处理中";
		if (control.paused) return "已暂停";
		if (status.teaching) return status.teach_mode === "EDIT" ? "编辑示教" : "拖动示教";
		if (status.active_task_id || status.active) return task?.state === "dwelling" ? "点位停留" : "运行中";
		return status.enabled ? "已使能 · 就绪" : "已失能 · 待机";
	}
	// ../../test/cs/source/diagnostics.mjs
	var faultNames = {
		node_safety_latched: "CAN通信安全锁存",
		hand_feedback_timeout: "手爪反馈超时",
		arm_feedback_timeout: "关节反馈超时"
	};
	function activeFault(status = {}) {
		if (status.requires_reconnect) return {
			key: "reconnect",
			title: "重启待核验，请断开并重新连接",
			detail: "已收到重启应答，需重新读取主控和各节点状态。"
		};
		if (status.fault && !["none", "unknown"].includes(status.fault)) {
			const node = Number(status.fault_detail?.node);
			return {
				key: `${status.fault}:${node || ""}`,
				title: `${node ? `节点${node}：` : ""}${faultNames[status.fault] || status.fault}`,
				detail: "设备已报告故障，请核对现场后处理；不会自动恢复或重发。"
			};
		}
		if (status.state === "EMERGENCY_STOP") return {
			key: "emergency_stop",
			title: "设备处于急停状态",
			detail: "先核对设备与任务状态，再由现场决定恢复。"
		};
		const offline = (status.nodes || []).filter((node) => !node.online);
		if (status.connected && offline.length) return {
			key: `offline:${offline.map((node) => node.id).join(",")}`,
			title: `节点${offline.map((node) => node.id).join("、")}离线`,
			detail: status.active ? "动作尚在等待，节点已离线；请核对现场，不要继续提交回放。" : "节点反馈异常，点位回放已禁用。"
		};
		if (status.requires_review) return {
			key: "review",
			title: "上次执行结果待核对",
			detail: "请保留日志并检查实际姿态，不要把超时当作未执行。"
		};
		if (status.port_open && !status.connected) return {
			key: "stale",
			title: "设备反馈已过期",
			detail: "串口仍被持有，当前位置与使能信息可能不是最新状态。"
		};
		return null;
	}
	function movementAllowed(status = {}, busy = false) {
		const control = controlState(status);
		return Boolean(status.connected && status.enabled === true && !busy && !status.teaching && status.state === "NORMAL" && status.operation?.state !== "waiting" && !status.active && !status.active_task_id && !status.queue && !control.pending && !control.paused && !activeFault(status));
	}
	function nodeStates(status = {}) {
		return Array.from({ length: 7 }, (_, index) => {
			const id = index + 1;
			const actual = status.nodes?.find((node) => node.id === id);
			const stale = !status.connected;
			const state = status.simulation ? "simulation" : stale || !actual ? "unknown" : actual.online ? "online" : "offline";
			const label = {
				simulation: "模拟",
				unknown: "未采集",
				online: "在线",
				offline: "离线"
			}[state];
			return {
				id,
				state,
				label,
				title: actual && !stale ? `节点${id} ${label}；反馈年龄 ${actual.age_ms ?? "未知"} ms` : `节点${id} ${label}`
			};
		});
	}
	function makeFaultSnapshot(edition, status, task, logs) {
		return {
			captured_at: (/* @__PURE__ */ new Date()).toISOString(),
			edition,
			fault: activeFault(status),
			status: JSON.parse(JSON.stringify(status)),
			task: task ? JSON.parse(JSON.stringify(task)) : null,
			logs: JSON.parse(JSON.stringify(logs.slice(-120)))
		};
	}
	// ../../test/cs/source/commandPolicy.mjs
	var queries = /* @__PURE__ */ new Set([
		"#STATUS",
		"#GETJPOS",
		"#GETLPOS",
		"#GETSPEED",
		"#GETCMDMODE",
		"#GETLIMIT",
		"#GETPID",
		"#ONLINE",
		"#TEACH_POINT"
	]);
	var directSettings = /* @__PURE__ */ new Set([
		"#CMDMODE",
		"#SETLIMIT",
		"#SETPID",
		"!HD_I",
		"!RGB_ON",
		"!RGB_OFF",
		"!RGB_MODE",
		"!RGB_CUSTOM"
	]);
	var maintenance = /* @__PURE__ */ new Set([
		...directSettings,
		"#OFFSET_J",
		"#REBOOT",
		"!HD_ZERO"
	]);
	var controls = /* @__PURE__ */ new Map([
		["!STOP", "stop"],
		["!PAUSE", "pause"],
		["!RESUME", "resume"]
	]);
	var pidMax = 5e3;
	function currentLimit(node) {
		return [
			1,
			2,
			3
		].includes(Number(node)) ? 2 : 1.2;
	}
	function parameterIssue(name, node, args) {
		const pid = name === "#SETPID";
		const fields = pid ? [
			"KP",
			"KI",
			"KD",
			"KV"
		] : [
			"ACC",
			"SPEED",
			"CURRENT"
		];
		const single = fields.includes(args[0]);
		const keys = single ? [args[0]] : fields;
		const values = single ? args.slice(1) : args;
		if (values.length !== keys.length || values.includes("")) return "请填写完整参数";
		if (pid) return values.every((value) => /^\d+$/.test(value) && Number(value) <= 5e3) ? "" : `PID 参数必须为 0～${pidMax} 的整数`;
		const bounds = {
			ACC: [1 / 51200, 100],
			SPEED: [0, 30],
			CURRENT: [.001, currentLimit(node)]
		};
		for (const [index, field] of keys.entries()) {
			const [min, max] = bounds[field];
			const value = Number(values[index]);
			if (!Number.isFinite(value) || value < min || value > max) {
				if (field === "SPEED") return "SPD 电机限速为 0～30 转/秒";
				if (field === "CURRENT") return `CUR 电流限制为 0.001～${max} A`;
				return "ACC 电机加速度限制为 0.00001953125～100；1000 仅为固件协议边界";
			}
		}
		return "";
	}
	function isQuery(command) {
		return queries.has(command.split(/\s+/, 1)[0]);
	}
	function commandButtonEnabled(status, command) {
		if (!status.connected) return false;
		const name = command.split(/\s+/, 1)[0];
		if (queries.has(name)) return true;
		if (name === "!START" || maintenance.has(name)) return !activeFault(status) && !status.teaching && !status.active && !status.active_task_id && !status.queue && status.operation?.state !== "waiting" && status.state === "NORMAL";
		return movementAllowed(status);
	}
	function needsCommandConfirmation(command) {
		const name = command.split(/\s+/, 1)[0];
		return !queries.has(name) && !directSettings.has(name);
	}
	function controlAction(command) {
		return controls.get(command);
	}
	function sameDevice(before, after) {
		return before.log_session_id === after.log_session_id && before.port === after.port && before.simulation === after.simulation && before.connected === after.connected;
	}
	function freshNodes(nodes) {
		return nodes?.length === 7 && nodes.every((node, index) => node.id === index + 1 && node.online === true && Number.isFinite(node.age_ms) && node.age_ms >= 0 && node.age_ms <= 250);
	}
	function commandIssue(status, command) {
		if (!command.trim() || /[\r\n\0]/.test(command)) return "每次只能发送一条非空命令";
		if (!status.connected) return "请先连接设备";
		if (isQuery(command)) return "";
		const name = command.split(/\s+/, 1)[0];
		if (name === "!TEACH_DRAG" || name === "!TEACH_ON") return "请在示教控制页核验 HOME 并确认扶稳，再进入拖动示教";
		if (name === "!TEACH_OFF" && !status.teaching) return "当前未处于示教状态";
		const fault = activeFault(status);
		if (fault) return fault.title;
		if (status.active_task_id || status.active || status.queue || status.operation?.state === "waiting") return "请等待当前任务和设备操作完成";
		if (status.teaching) {
			if (name === "!TEACH_OFF" || name === "!TEACH_EDIT") return "";
			if (!(name.startsWith("&") && status.teach_mode === "EDIT")) return "请先退出示教";
		} else if (status.state !== "NORMAL" || status.fault !== "none") return "请先核对设备状态和故障";
		if (maintenance.has(name)) {
			if (status.teach_mode !== "OFF") return "请核对示教模式";
			if (status.enabled !== false || status.hand_enabled === true) return "请先确认机械臂和手爪均已失能";
			if (!freshNodes(status.nodes)) return "请核对七个节点的在线状态和反馈时间";
			if (name === "#SETLIMIT" || name === "#SETPID") {
				const [, node, ...args] = command.trim().split(/\s+/);
				if (node) return parameterIssue(name, node, args);
			}
		} else if (name !== "!START" && status.enabled !== true) return "请先启动机械臂，等待使能反馈";
		if (name === "!HD_POS" && (!status.hand_reference || !Number.isFinite(status.hand_percent))) return "J7 开度参考未就绪，启动时会自动建立，请核对设备反馈";
		if ([
			"!HD_O",
			"!HD_C",
			"!HD_POS"
		].includes(name) && status.hand_enabled === false) return "请先使能手爪";
		return "";
	}
	function commandPrompt(command) {
		const [name, node] = command.split(/\s+/);
		const target = Number(node) === 0 ? "REF 主控" : node ? "J" + node : "REF 主控和全部节点";
		const prefix = "即将执行 " + command + "。";
		switch (name) {
			case "!START": return "启动将回到 REST。若缺少 J7 开度参考，手爪将自动张开再闭合。请确认手爪空载、运动区域已清空。";
			case "!CALIBRATION": return "将按当前位置重写六轴零偏并运动至 REST。请确认已人工对齐 HOME，运动区域已清空。";
			case "!HD_ZERO": return "手爪将自动开合并改写原标定。请确认机械臂失能，手爪空载且没有遮挡。";
			case "#OFFSET_J": return prefix + "将把当前位置写为永久零偏。" + (node === "all" || Number(node) === 7 ? "原手爪标定会失效。" : "") + (node === "all" ? "全部节点和主控将重启，需重新连接。" : "") + "请确认已对齐零点。";
			case "#REBOOT": return prefix + target + "将重启，请核对失能和上电状态。" + (node && Number(node) !== 0 ? "收到应答后仍需查询节点状态。" : "重启后请重新连接并核对设备和标定。");
			case "!TEACH_EDIT":
			case "!TEACH_OFF": return prefix + "请先扶稳机械臂，切换后将按当前位置重新使能。";
			default: return prefix + (maintenance.has(name) ? "请核对失能状态、节点和参数。" : "请核对设备和参数，确认运动区域已清空。");
		}
	}
	// ../../test/cs/runtime/api.js
	var clone = (value) => JSON.parse(JSON.stringify(value));
	var storageKey = "t3-offline-programs-v1";
	var status = {
		simulation: true,
		connected: true,
		enabled: true,
		homed: true,
		teaching: false,
		active: false,
		active_task_id: null,
		queue: 0,
		teach_mode: "OFF",
		teach_point_supported: true,
		state: "NORMAL",
		fault: "none",
		requires_review: false,
		joints_deg: [...home],
		hand_percent: 0,
		hand_reference: true,
		hand_online: true,
		hand_enabled: true,
		hand_calibrated: true,
		status_age_ms: 0,
		rgb_enabled: true,
		rgb_mode: 11,
		port: "离线演示",
		port_open: false,
		baudrate: 115200,
		nodes: Array.from({ length: 7 }, (_, index) => ({
			id: index + 1,
			online: true,
			age_ms: 0
		}))
	};
	var programs = [{
		id: "demo",
		name: "离线示教示例",
		note: "仅用于页面交互预览",
		revision: 1,
		points: [newPoint(), {
			...newPoint(),
			joints_deg: [
				10,
				0,
				90,
				0,
				0,
				0
			],
			note: "第二个演示点"
		}]
	}];
	try {
		const saved = JSON.parse(globalThis.localStorage?.getItem(storageKey) || "null");
		if (Array.isArray(saved) && saved.every((item) => typeof item.id === "string" && Array.isArray(item.points))) programs = saved;
	} catch {}
	var tasks = /* @__PURE__ */ new Map();
	var logs = [];
	var commands = [
		"#STATUS",
		"#GETJPOS",
		"#GETLPOS",
		"#GETSPEED",
		"#GETCMDMODE",
		"#ONLINE",
		"#TEACH_POINT",
		"#CMDMODE 1",
		"#GETLIMIT all",
		"#GETPID all",
		"#SETLIMIT 1 10 5 0.5",
		"#SETPID 1 30 0 20 0",
		"#OFFSET_J 1",
		"#REBOOT 1",
		"!START",
		"!CLOSE",
		"!HOME",
		"!RESET",
		"!STOP",
		"!PAUSE",
		"!RESUME",
		"!TEACH_EDIT",
		"!TEACH_OFF",
		"!CALIBRATION",
		"!HD_O",
		"!HD_C",
		"!HD_POS 50",
		"!HD_I 0.5",
		"!HD_ZERO",
		"!HD_EN",
		"!HD_DIS",
		"!RGB_ON",
		"!RGB_OFF",
		"!RGB_MODE 1",
		"!RGB_CUSTOM 80 200 120"
	].map((example) => ({
		name: example.split(" ")[0],
		example,
		description: "离线交互示例，不发送设备指令",
		readonly: /^#(?:GET|STATUS|ONLINE|TEACH_POINT)/.test(example)
	}));
	var parameters = status.nodes.map(() => ({
		LIMIT: {
			ACC: 10,
			SPEED: 5,
			CURRENT: .5
		},
		PID: {
			KP: 30,
			KI: 0,
			KD: 20,
			KV: 0
		}
	}));
	var commandMode = 1;
	var sequence = 1;
	var sampleSeq = 0;
	function save() {
		try {
			globalThis.localStorage?.setItem(storageKey, JSON.stringify(programs));
		} catch {}
	}
	function log(text, direction = "rx") {
		logs.push({
			seq: sequence++,
			direction,
			text,
			at: (/* @__PURE__ */ new Date()).toISOString()
		});
		if (logs.length > 300) logs.shift();
	}
	function readLogs(after = 0) {
		return clone(logs.filter((row) => row.seq > after));
	}
	function finish(task, state) {
		task.state = state;
		status.active = false;
		status.active_task_id = null;
		status.state = "NORMAL";
		if (state === "succeeded") {
			task.completed_points = task.total_points;
			status.joints_deg = [...task.target.joints_deg];
			if (task.target.hand_action === "percent") status.hand_percent = task.target.hand_percent;
			if (task.target.hand_action === "open") status.hand_percent = 100;
			if (task.target.hand_action === "close") status.hand_percent = 0;
		}
		log(`离线任务：${state === "succeeded" ? "完成" : "已停止"}，未连接真实设备`);
	}
	function readStatus() {
		const task = tasks.get(status.active_task_id);
		if (task?.state === "running") {
			const fraction = Math.min(1, (Date.now() - task.started_ms) / task.duration_ms);
			task.completed_points = Math.floor(task.total_points * fraction);
			const current = Math.min(task.total_points - 1, task.completed_points);
			task.current_index = task.start_index + current % task.segment_length;
			task.current_loop = 1 + Math.floor(current / task.segment_length);
			if (fraction === 1) finish(task, "succeeded");
		}
		return clone(status);
	}
	function readTask(id) {
		return clone(tasks.get(id) || null);
	}
	function nodeParameters(name, target = "all", ...args) {
		const nodes = target === "all" ? status.nodes : status.nodes.filter((node) => String(node.id) === target);
		if (!nodes.length) throw new Error("请指定节点 1～7");
		if (name === "#ONLINE") return nodes.map((node) => `J${node.id} ${node.online ? "在线" : "离线"}`).join("，");
		const group = name.slice(4);
		const keys = Object.keys(parameters[0][group]);
		const selected = keys.includes(args[0]) ? [args.shift()] : keys;
		if (name.startsWith("#SET")) {
			const values = args.map(Number);
			if (nodes.length !== 1 || values.length !== selected.length || !values.every(Number.isFinite)) throw new Error("请选择一个节点并填写完整参数");
			selected.forEach((key, index) => {
				parameters[nodes[0].id - 1][group][key] = values[index];
			});
		} else if (args.length) throw new Error("查询参数无效");
		return nodes.map(({ id }) => `J${id} ` + selected.map((key) => `${key}:${parameters[id - 1][group][key]}`).join(" ")).join("；");
	}
	function validatePoint(point) {
		if (!Array.isArray(point.joints_deg) || point.joints_deg.length !== 6 || point.joints_deg.some((value, index) => !Number.isFinite(value) || value < jointLimits[index][0] || value > jointLimits[index][1])) throw new Error("关节目标超出允许范围");
		if (!Number.isFinite(point.speed) || point.speed <= 0 || point.speed > 100) throw new Error("速度必须大于 0 且不超过 100");
		if (![
			"none",
			"open",
			"close",
			"percent"
		].includes(point.hand_action) || !Number.isFinite(point.hand_percent) || point.hand_percent < 0 || point.hand_percent > 100) throw new Error("手爪动作或开度无效");
		if (!Number.isInteger(point.dwell_ms) || point.dwell_ms < 0 || point.dwell_ms > 36e5 || !Number.isInteger(point.time_ms) || point.time_ms < 0 || point.time_ms > 4294967295) throw new Error("停留时间或录制时间无效");
		if (!["edit", "manual"].includes(point.kind) || typeof point.note !== "string" || point.note.length > 1e3) throw new Error("点位类型或备注无效");
	}
	function startTask(points, { loops = 1, speed_scale = 1, start_index = 0 } = {}) {
		if (status.active_task_id) throw new Error("已有离线任务正在运行");
		if (!status.connected || !status.enabled || status.teaching || status.state !== "NORMAL") throw new Error("当前演示状态不允许运动");
		if (!points.length) throw new Error("请先添加点位");
		points.forEach((point) => validatePoint({
			...newPoint(),
			...point
		}));
		if (!Number.isInteger(loops) || loops < 1 || loops > 999) throw new Error("循环次数应为 1～999 的整数");
		if (!Number.isInteger(start_index) || start_index < 0 || start_index >= points.length) throw new Error("起始点无效");
		if (!status.hand_reference && points.slice(start_index).some((point) => point.hand_action === "percent")) throw new Error("J7 开度参考未就绪，启动时会自动建立");
		if (!Number.isFinite(speed_scale) || speed_scale < .1 || speed_scale > 3) throw new Error("倍率应为 0.1～3");
		const count = (points.length - start_index) * loops;
		const id = `offline-${Date.now()}-${sequence++}`;
		const task = {
			id,
			state: "running",
			completed_points: 0,
			current_index: start_index,
			current_loop: 1,
			start_index,
			segment_length: points.length - start_index,
			speed_scale,
			total_points: count,
			loops,
			started_ms: Date.now(),
			duration_ms: Math.max(2500, count * 800) / speed_scale,
			target: clone(points.at(-1)),
			error: null
		};
		tasks.set(id, task);
		status.active_task_id = id;
		status.active = true;
		log("离线演示任务已开始；仅更新页面示例数据");
		return {
			task_id: id,
			message: "离线演示任务已提交"
		};
	}
	async function request(path, method = "GET", body) {
		const url = new URL(path, "http://offline.invalid");
		const parts = url.pathname.split("/").filter(Boolean);
		readStatus();
		if (path === "/health") return {
			ok: true,
			runtime: "offline_preview",
			version: "离线预览"
		};
		if (path === "/status") return readStatus();
		if (path === "/device/commands") return { commands: clone(commands) };
		if (path === "/device/ports") return { ports: [{
			device: "离线演示",
			description: "本地交互示例"
		}] };
		if (path === "/device/command") {
			const command = String(body?.command || "").trim();
			if (!command) throw new Error("请输入指令");
			log(command, "tx");
			const [name, ...args] = command.split(/\s+/);
			const query = commands.find((item) => item.name === name)?.readonly;
			const issue = !controlAction(command) && commandIssue(status, command);
			if (issue) throw new Error(issue);
			if (query === void 0) throw new Error("离线演示暂不支持该命令");
			let detail = command + " 已处理";
			if ([
				"#ONLINE",
				"#GETLIMIT",
				"#SETLIMIT",
				"#GETPID",
				"#SETPID"
			].includes(name)) detail = nodeParameters(name, ...args);
			else if (name === "#CMDMODE") {
				const mode = Number(args[0]);
				if (args.length !== 1 || !Number.isInteger(mode) || mode < 1 || mode > 4) throw new Error("命令模式应为 1～4");
				commandMode = mode;
			} else if (name === "!RGB_ON" || name === "!RGB_OFF") {
				if (args.length) throw new Error("灯光开关不接受参数");
				status.rgb_enabled = name === "!RGB_ON";
				detail = status.rgb_enabled ? "灯光已开启" : "灯光已关闭";
			} else if (name === "!RGB_MODE") {
				if (args.length !== 1 || !/^\d+$/.test(args[0]) || Number(args[0]) > 11) throw new Error("灯效模式应为 0～11 的整数");
				status.rgb_mode = Number(args[0]);
				detail = "灯效模式：" + status.rgb_mode;
			} else if (name === "!RGB_CUSTOM") {
				if (args.length !== 3 || args.some((value) => !/^\d+$/.test(value) || Number(value) > 255)) throw new Error("RGB 需要三个 0～255 的整数");
				status.rgb_mode = 8;
				detail = "自定义颜色：" + args.join("，");
			} else if ([
				"#REBOOT",
				"#OFFSET_J",
				"!CALIBRATION",
				"!HD_ZERO"
			].includes(name)) throw new Error("离线演示不执行重启、零偏或标定");
			else if (command === "#GETCMDMODE") detail = "命令模式：" + commandMode;
			else if (command === "#GETJPOS") detail = "关节位置：" + status.joints_deg.map((value) => Number(value).toFixed(2)).join(" ");
			else if (command === "#GETLPOS") detail = "未计算笛卡尔位姿";
			else if (command === "#GETSPEED") detail = "当前速度：" + (status.active ? "未采集" : "0");
			else if (command === "#STATUS") detail = `状态：${status.state}，${status.enabled ? "已使能" : "已失能"}，灯光：${status.rgb_enabled ? "开启" : "关闭"}，模式：${status.rgb_mode}`;
			else if (command === "#TEACH_POINT") {
				const sample = await request("/teach/point");
				detail = `>${[...sample.joints_deg, sample.hand_percent].map((value) => Number(value).toFixed(2)).join(",")}`;
			} else if (command === "!TEACH_OFF" || command === "!TEACH_EDIT") await request("/teach/mode", "POST", {
				enabled: command === "!TEACH_EDIT",
				mode: command.slice(7)
			});
			else if (command === "!START") {
				if (!status.hand_reference) {
					if (!status.hand_online || !status.hand_calibrated) throw new Error("J7 离线或未标定，无法建立开度参考");
					status.hand_percent = 0;
					status.hand_reference = true;
				}
				status.enabled = true;
				status.hand_enabled = true;
			} else if (command === "!CLOSE") {
				status.enabled = false;
				status.hand_enabled = false;
				status.hand_percent = 0;
				status.joints_deg = [
					0,
					-75,
					180,
					0,
					0,
					0
				];
			} else if (command === "!HOME") status.joints_deg = [...home];
			else if (command === "!RESET") status.joints_deg = [
				0,
				-75,
				180,
				0,
				0,
				0
			];
			else if (command === "!HD_EN" || command === "!HD_DIS") status.hand_enabled = command === "!HD_EN";
			else if (command === "!HD_O") {
				status.hand_percent = 100;
				status.hand_reference = true;
			} else if (command === "!HD_C") status.hand_percent = 0;
			else if (command.startsWith("!HD_POS ")) {
				const value = Number(command.split(" ")[1]);
				if (!status.hand_reference) throw new Error("J7 开度参考未就绪，启动时会自动建立");
				if (!status.hand_enabled) throw new Error("手爪未使能");
				if (!Number.isInteger(value) || value < 0 || value > 100) throw new Error("手爪开度范围为0～100");
				status.hand_percent = value;
			} else if (command === "!STOP") {
				const task = tasks.get(status.active_task_id);
				if (task) finish(task, "stopped");
				status.teaching = false;
				status.teach_mode = "OFF";
				status.requires_review = true;
				status.state = "EMERGENCY_STOP";
			} else if (command === "!RESUME" && status.state === "EMERGENCY_STOP") {
				status.state = "NORMAL";
				status.requires_review = false;
				status.hand_reference = false;
			} else if (command === "!RESUME" || command === "!PAUSE") {
				if (!status.active_task_id) throw new Error("当前没有可操作的离线任务");
				await request(`/tasks/${status.active_task_id}/control`, "POST", { command: command.slice(1).toLowerCase() });
			}
			const response = command === "#TEACH_POINT" ? detail : "离线演示：" + detail;
			log(response);
			return {
				id: sequence++,
				command,
				lines: [response],
				message: "离线交互完成，未发送设备指令"
			};
		}
		if (path === "/settings" && method === "GET") return {
			record_interval_ms: 200,
			still_threshold_deg: .5,
			edit_speed_limit: 5
		};
		if ([
			"/teach/prepare",
			"/teach/mode",
			"/teach/point"
		].includes(path)) {
			if (!status.connected || status.active || status.active_task_id || status.queue || status.state !== (status.teaching ? "TEACHING" : "NORMAL") || status.requires_review || status.fault !== "none" || status.nodes.some((node) => !node.online)) throw new Error("请先确认模拟机械臂已连接、空闲且无故障");
			if (path === "/teach/point") {
				if (!status.teaching) throw new Error("请先进入示教");
				return {
					...readStatus(),
					hand_valid: status.hand_reference && status.hand_calibrated && Number.isFinite(status.hand_percent),
					sample_seq: ++sampleSeq,
					sample_ms: Date.now()
				};
			}
			const prepare = path === "/teach/prepare";
			const mode = prepare ? "EDIT" : body.mode ?? (body.enabled ? "DRAG" : "OFF");
			if (!prepare && (![
				"OFF",
				"EDIT",
				"DRAG"
			].includes(mode) || body.enabled !== (mode !== "OFF"))) throw new Error("示教开关与子模式不一致");
			if (prepare && status.teaching) throw new Error("已经处于示教状态");
			if (!status.teaching && mode !== "OFF" || mode === "DRAG") {
				if (!status.enabled) throw new Error("请先使能模拟机械臂");
				if (home.some((angle, index) => !Number.isFinite(status.joints_deg[index]) || Math.abs(angle - status.joints_deg[index]) > .5)) throw new Error("请先在运动控制中执行 HOME，到位后再进入示教");
			}
			if (prepare) return {
				ready: true,
				simulation: true
			};
			if (mode === "DRAG" && body.supported_by_operator !== true) throw new Error("请先确认已扶稳机械臂");
			if (status.teaching || body.enabled) {
				status.enabled = mode !== "DRAG";
				status.hand_enabled = status.enabled;
			}
			status.teaching = body.enabled;
			status.teach_mode = mode;
			status.state = status.teaching ? "TEACHING" : "NORMAL";
			return readStatus();
		}
		if (path === "/motion" && method === "POST") return startTask([body]);
		if (parts[0] === "tasks") {
			const task = tasks.get(parts[1]);
			if (!task) throw new Error("离线任务不存在");
			if (parts[2] === "control") {
				if (task.id !== status.active_task_id) throw new Error("离线任务已结束");
				if (body.command === "pause" && task.state === "running") {
					task.remaining_ms = Math.max(1, task.duration_ms - (Date.now() - task.started_ms));
					task.state = "paused";
					status.state = "PAUSED";
				} else if (body.command === "resume" && task.state === "paused") {
					task.started_ms = Date.now() - (task.duration_ms - task.remaining_ms);
					task.state = "running";
					status.state = "NORMAL";
				} else if (["stop", "cancel"].includes(body.command)) finish(task, body.command === "stop" ? "stopped" : "canceled");
				else throw new Error("当前离线任务状态不支持该操作");
				return { message: "离线任务状态已更新" };
			}
			return clone(task);
		}
		if (parts[0] === "programs") {
			const program = programs.find((item) => item.id === parts[1]);
			if (parts.length === 1 && method === "GET") return clone(programs.map((item) => ({
				...item,
				point_count: item.points.length
			})));
			if (method === "GET") {
				if (!program) throw new Error("示教程序不存在");
				return clone(program);
			}
			if (parts[2] === "record") {
				if (!program) throw new Error("示教程序不存在");
				if (program.points.length >= 1e3) throw new Error("程序点位已达 1000 个");
				const sample = await request("/teach/point");
				const hand = url.searchParams.get("include_hand") !== "false";
				if (sample.teach_mode !== "DRAG" || hand && !sample.hand_valid) throw new Error("拖动示教反馈无效");
				const point = {
					...newPoint(),
					kind: "manual",
					joints_deg: sample.joints_deg,
					hand_action: hand ? "percent" : "none",
					hand_percent: hand ? sample.hand_percent : 0
				};
				validatePoint(point);
				program.points.push(point);
				program.revision++;
				save();
				return clone(program);
			}
			if (parts[2] === "run") {
				if (!program) throw new Error("示教程序不存在");
				return startTask(program.points, body);
			}
			if (method === "DELETE") {
				if (!program) throw new Error("示教程序不存在");
				if (status.active_task_id || status.active || status.queue) throw new Error("程序执行期间不能删除程序");
				programs = programs.filter((item) => item.id !== program.id);
				save();
				return {
					id: program.id,
					deleted: true
				};
			}
			if (!["POST", "PUT"].includes(method)) throw new Error("离线预览暂不支持该操作");
			if (method === "PUT" && (!program || body.expected_revision !== program.revision)) throw new Error("程序已变化，请重新载入");
			if (!body.name?.trim() || body.name.length > 100) throw new Error("程序名称必须为 1～100 字");
			if (programs.some((item) => item !== program && item.name === body.name.trim())) throw new Error("程序名称已存在");
			if ((body.note ?? "").length > 2e3) throw new Error("程序备注不能超过 2000 字");
			if (!Array.isArray(body.points) || body.points.length > 1e3) throw new Error("点位数量不符合要求");
			const points = body.points.map((point) => ({
				...newPoint(),
				...point
			}));
			points.forEach(validatePoint);
			const value = {
				id: program?.id || `program-${Date.now()}-${sequence++}`,
				name: body.name.trim(),
				note: body.note || "",
				points: clone(points),
				revision: (program?.revision || 0) + 1
			};
			if (program) Object.assign(program, value);
			else programs.push(value);
			save();
			return clone(value);
		}
		throw new Error(`离线预览尚未实现此接口：${path}`);
	}
	// ../../test/cs/source/commandConfirmation.mjs
	var COMMAND_CONFIRMATION_WINDOW_MS = 3e5;
	function deviceKey(status = {}) {
		return [
			status.log_session_id || "",
			status.port || "",
			status.simulation ? "simulation" : "device",
			status.connected ? "connected" : "disconnected"
		].join("|");
	}
	function createCommandConfirmation(now = Date.now, windowMs = COMMAND_CONFIRMATION_WINDOW_MS) {
		let expiresAt = 0;
		let key = "";
		function active(status = {}) {
			return Boolean(status.connected && expiresAt > now() && key === deviceKey(status));
		}
		function grant(status = {}) {
			if (!status.connected) return false;
			key = deviceKey(status);
			expiresAt = now() + windowMs;
			return true;
		}
		function touch(status = {}) {
			if (!active(status)) return false;
			expiresAt = now() + windowMs;
			return true;
		}
		function clear() {
			expiresAt = 0;
			key = "";
		}
		return {
			active,
			grant,
			touch,
			clear
		};
	}
	// ../../test/cs/source/statusChannel.mjs
	var channelNames = {
		connecting: "WebSocket连接中",
		live: "WebSocket已连接",
		reconnecting: "HTTP兜底 · WebSocket重连中",
		polling: "HTTP轮询",
		stopped: "状态订阅已停止"
	};
	function channelLabel(value) {
		return channelNames[value] || "状态通道未知";
	}
	// ../../test/cs/runtime/statusUpdates.js
	function createStatusUpdates(options) {
		let timer;
		let cursor = 0;
		function refresh() {
			const status = readStatus();
			options.onStatus(status);
			const identifier = status.active_task_id || options.getTask()?.id;
			if (identifier) options.onTask(readTask(identifier));
			options.onHealth({
				ok: true,
				runtime: "offline_preview"
			});
			const entries = readLogs(cursor);
			if (entries.length) {
				options.onLogs(entries, { sessionId: "offline-preview" });
				cursor = entries.at(-1).seq;
			}
		}
		return {
			refresh,
			refreshDeviceStatus() {
				refresh();
				return Promise.resolve(readStatus());
			},
			applyDeviceStatus: options.onStatus,
			resetLogs() {
				cursor = 0;
			},
			start() {
				options.onChannel("live");
				refresh();
				timer = setInterval(refresh, 100);
			},
			stop() {
				clearInterval(timer);
			}
		};
	}
	// ../../test/cs/source/deviceConnection.mjs
	function setTarget(connection, target) {
		connection.ports = target ? [target] : [];
		connection.port = target?.device ?? "";
	}
	function syncConnectionStatus(connection, status) {
		if (status.simulation || !(status.connected || status.port_open)) return;
		if (typeof status.port === "string" && status.port.trim() && status.port !== connection.port) {
			if (!connection.scanned) connection.port = status.port;
			else {
				const active = connection.detectedPorts.find((item) => item.device === status.port);
				if (active || connection.port) setTarget(connection, active);
			}
		}
		if (Number.isSafeInteger(status.baudrate) && status.baudrate > 0) connection.baudrate = status.baudrate;
	}
	function connectionPolicy(status, connection, busy = false) {
		const attached = !status.simulation && Boolean(status.connected || status.port_open);
		const pending = Boolean(connection.phase);
		const selectedPort = status.bridge_online !== false && !connection.scanFailed && connection.ports.some((item) => item.device === connection.port && item.available !== false);
		return {
			attached,
			canEdit: !busy && !pending && !attached,
			canScan: !busy && !pending && !status.simulation,
			canToggle: !busy && !pending && !status.simulation && (attached || selectedPort),
			label: connection.phase === "connecting" ? "连接中…" : connection.phase === "disconnecting" ? "断开中…" : attached ? "断开连接" : "连接设备"
		};
	}
	function isIdentifiedPort(item) {
		if (typeof item?.device !== "string" || !item.device.trim() || item.available === false) return false;
		if (item.configured || item.identified) return true;
		const description = typeof item?.description === "string" ? item.description.trim().toLowerCase() : "";
		const hasDescription = Boolean(description && description !== "n/a");
		const hasIdentity = [
			"vid",
			"pid",
			"serial_number",
			"manufacturer",
			"product",
			"location",
			"hwid"
		].some((key) => {
			const value = item?.[key];
			const normalized = value === null || value === void 0 ? "" : String(value).trim().toLowerCase();
			return Boolean(normalized && normalized !== "n/a");
		});
		return hasDescription || hasIdentity || /\/dev\/tty(?:USB|ACM)\d+$/i.test(item.device);
	}
	function portPriority(item) {
		if (item.configured) return 0;
		if (/\bREF\b/i.test([item.product, item.description].join(" "))) return 1;
		if (item.vid != null || /\/dev\/tty(?:USB|ACM)\d+$/i.test(item.device) || /\bUSB\b/i.test([item.description, item.hwid].join(" "))) return 2;
		return 3;
	}
	function selectPort(candidates, status, previous) {
		if (!status.simulation && (status.connected || status.port_open) && status.port) return candidates.find((item) => item.device === status.port);
		return candidates.sort((a, b) => portPriority(a) - portPriority(b) || Number(b.device === previous) - Number(a.device === previous) || a.device.localeCompare(b.device, "en", { numeric: true }))[0];
	}
	function createDeviceConnection({ connection, getStatus, isBusy, request, perform, applyStatus, refreshStatus, confirm, resetLogs }) {
		let revision = 0;
		let checking = false;
		function invalidatePorts() {
			revision++;
			connection.detectedPorts = [];
			connection.scanned = false;
			connection.scanFailed = false;
			setTarget(connection, null);
		}
		function applyPorts(result) {
			const candidates = Array.isArray(result.ports) ? result.ports.filter(isIdentifiedPort) : [];
			const target = selectPort(candidates, getStatus(), connection.port);
			connection.detectedPorts = candidates;
			setTarget(connection, target);
			connection.scanned = true;
			connection.scanFailed = false;
			return { message: target ? "识别到 1 个端口" : "未识别到端口" };
		}
		function idle() {
			const status = getStatus();
			return !isBusy() && !connection.phase && !connection.scanning && !status.simulation && status.bridge_online !== false && (!connection.scanned || !status.connected && !status.port_open);
		}
		async function checkPorts() {
			if (checking || !idle()) return;
			const current = revision;
			checking = true;
			try {
				const result = await request("/device/ports");
				if (current === revision && idle()) applyPorts(result);
			} catch {
				if (current === revision && idle()) connection.scanFailed = true;
			} finally {
				checking = false;
			}
		}
		async function scan() {
			if (isBusy() || connection.phase || connection.scanning) return;
			const current = ++revision;
			return perform(async () => {
				connection.scanning = true;
				try {
					const result = await request("/device/ports");
					if (current === revision) return applyPorts(result);
				} catch (error) {
					if (current !== revision) return;
					connection.scanFailed = true;
					throw error;
				} finally {
					connection.scanning = false;
				}
			});
		}
		async function toggle() {
			if (isBusy() || connection.phase) return;
			revision++;
			let status = getStatus();
			let disconnecting = connectionPolicy(status, connection).attached;
			if (disconnecting && !status.connected) {
				if (!(status.requires_reconnect ? await confirm("断开重启前的连接", "断开后请刷新端口，重新连接并核验主控、节点和标定状态。") : await confirm("断开异常连接", "当前设备状态已过期。断开串口不会证明机械臂已经停止，请先在现场核对状态，再重新连接。"))) return;
				if (isBusy() || connection.phase) return;
				status = getStatus();
				disconnecting = connectionPolicy(status, connection).attached;
				if (!disconnecting) return;
			}
			return perform(async () => {
				const port = connection.port.trim();
				if (!disconnecting && !port) throw new Error("请选择已识别的设备端口，也可以点击刷新串口");
				const baudrate = Number(connection.baudrate);
				if (!disconnecting && (!Number.isSafeInteger(baudrate) || baudrate <= 0)) throw new Error("波特率请输入大于0的整数");
				connection.phase = disconnecting ? "disconnecting" : "connecting";
				try {
					const result = await request(`/device/${disconnecting ? "disconnect" : "connect"}`, "POST", disconnecting ? void 0 : {
						port,
						baudrate
					});
					if (disconnecting) applyStatus({
						...getStatus(),
						connected: false,
						port_open: false,
						hand_reference: false,
						status_age_ms: null
					});
					else if (result.status) applyStatus({
						...getStatus(),
						...result.status
					});
					resetLogs();
					await refreshStatus();
					return result;
				} catch (error) {
					try {
						await refreshStatus();
					} catch {}
					throw error;
				} finally {
					connection.phase = "";
				}
			});
		}
		return {
			scan,
			toggle,
			checkPorts,
			invalidatePorts
		};
	}
	// ../../test/cs/source/terminalCommands.mjs
	function completeCommand(value, commands) {
		const prefix = value.trimStart().toUpperCase();
		if (!prefix || /\s/.test(prefix)) return {
			value,
			matches: []
		};
		const matches = commands.filter((item) => item.name.startsWith(prefix));
		if (matches.length === 1) return {
			value: matches[0].name,
			matches
		};
		if (!matches.length) return {
			value,
			matches
		};
		let common = matches[0].name;
		while (!matches.every((item) => item.name.startsWith(common))) common = common.slice(0, -1);
		return {
			value: common,
			matches
		};
	}
	function createCommandHistory(limit = 100) {
		const entries = [];
		let index = 0;
		let draft = "";
		function push(value) {
			const command = value.trim();
			if (!command) return;
			if (entries.at(-1) !== command) entries.push(command);
			if (entries.length > limit) entries.shift();
			index = entries.length;
			draft = "";
		}
		function recall(step, currentValue = "") {
			if (!entries.length) return currentValue;
			if (index === entries.length && step < 0) draft = currentValue;
			index = Math.max(0, Math.min(entries.length, index + step));
			return index === entries.length ? draft : entries[index];
		}
		return {
			push,
			recall,
			size: () => entries.length
		};
	}
	function terminalAlert(direction, text) {
		if (direction === "tx") return;
		if (direction === "error" || /\b(?:Error|ERR|Failed|Replaced|NOT OK)\b(?![:=]\d)/i.test(text) || /^(?:错误|故障|异常)[:：]|执行失败/.test(text)) return "error";
		if (direction === "warning" || direction === "warn" || /\bWarn(?:ing)?\b(?![:=]\d)/i.test(text) || /^(?:警告|告警|注意)[:：]/.test(text)) return "warning";
	}
	function terminalLevel(direction, text) {
		if (direction === "tx") return "tx";
		const alert = terminalAlert(direction, text);
		if (alert) return alert;
		if (direction === "rx") {
			if (/^(?:Reboot OK|OffsetJ OK all rebooting)\b/i.test(text)) return "warning";
			if (/^FAULT:(?!(?:none|unknown|0)\b)\S+|\bOFFLINE:1\b/i.test(text)) return "error";
			if (/\b(?:has_offline|NL|WARN:1|PASSIVE:1|stalled=1)\b/i.test(text)) return "warning";
			if (/^(?:Status|Online|GetLimit)\s+End\b/i.test(text)) return "success";
			if (/^(?:Status|Online|GetLimit)\s+/i.test(text)) return "rx";
			if (/^(?:[\w!#-]+\s+)?(?:OK|Done|Completed)\b/i.test(text)) return "success";
		}
		if (/未识别到端口|暂不可用|待核对|已取消|请重新核对/.test(text)) return "warning";
		if (direction === "success" || /^(?:灯光设置已通过主控回读核验|串口连接成功|离线交互完成|离线任务：完成)/.test(text) || /^(?:任务状态：)?(?:执行|指令|操作|任务)?已?完成$/.test(text)) return "success";
		return direction === "rx" ? "rx" : "system";
	}
	function formatTeachPoint(text) {
		const match = /^TeachPoint OK ((?:[+-]?(?:\d+(?:\.\d+)?|\.\d+)\s+){6})HAND:([+-]?(?:\d+(?:\.\d+)?|\.\d+))\b/.exec(text);
		if (!match) return text;
		const joints = match[1].trim().split(/\s+/).map((value) => Number(value).toFixed(2));
		const hand = Number(match[2]).toFixed(2);
		return `>${[...joints, hand].join(",")}`;
	}
	function terminalDisplay(row) {
		const match = (row.direction === "tx" ? /^T:(\d+) / : row.direction === "rx" ? /^R:(\d+) / : null)?.exec(row.text);
		const matches = !match || String(row.transactionId) === match[1];
		const text = match && matches ? row.text.slice(match[0].length) : row.text;
		const displayText = row.direction === "rx" ? formatTeachPoint(text) : text;
		const replyKey = row.direction === "rx" && row.sessionId && matches && /^\d+$/.test(row.transactionId) ? `rx:${row.sessionId}:${row.transactionId}` : null;
		const level = terminalLevel(row.direction, text);
		const marker = row.direction === "tx" ? ">>>" : row.direction === "rx" ? "<<<" : level === "error" ? "!!!" : level === "warning" ? "!" : "·";
		return {
			...row,
			marker,
			displayText,
			level,
			error: level === "error",
			replyKey
		};
	}
	var replyPriority = [
		"rx",
		"success",
		"warning",
		"error"
	];
	function terminalEntries(rows) {
		const entries = /* @__PURE__ */ new Map();
		for (let index = rows.length - 1; index >= 0; index--) {
			const line = terminalDisplay(rows[index]);
			const id = line.replyKey ?? line.id;
			const entry = entries.get(id);
			if (!entry) {
				entries.set(id, {
					id,
					at: line.at,
					direction: line.direction,
					marker: line.marker,
					transactionId: line.transactionId,
					level: line.level,
					text: line.text,
					lines: [line]
				});
				continue;
			}
			entry.lines.push(line);
			if (replyPriority.indexOf(line.level) > replyPriority.indexOf(entry.level)) entry.level = line.level;
		}
		for (const entry of entries.values()) {
			if (entry.lines.length === 1) continue;
			entry.lines.sort((a, b) => a.seq - b.seq);
			entry.text = entry.lines.map((line) => line.text).join("\n");
		}
		return [...entries.values()];
	}
	// ../../test/cs/source/terminalLog.mjs
	function stripNoticeEnvelope(text) {
		return String(text ?? "").replace(/^(?:[TR]:\d+\s+)+/, "").trim();
	}
	function isSuppressedNotice(text) {
		const value = stripNoticeEnvelope(text);
		return value === "设备已确认指令完成" || value.startsWith("串口连接成功") || value === "回放任务已提交" || /^\u4efb\u52a1\u72b6\u6001\uff1a(?:\u7b49\u5f85\u6267\u884c|\u8fd0\u884c\u4e2d|\u70b9\u4f4d\u505c\u7559|\u5df2\u6682\u505c|\u6267\u884c\u5b8c\u6210|\u6267\u884c\u5931\u8d25|\u5df2\u505c\u6b62|\u5df2\u53d6\u6d88|\u4e2d\u65ad\u5f85\u6838\u5bf9)$/.test(value) || /^(?:\u5df2\u8fdb\u5165|\u5df2\u9000\u51fa|\u5df2\u5207\u6362\u81f3)\u793a\u6559/.test(value) || value === "程序与点位已保存" || value === "已删除示教程序" || value.startsWith("已导入并保存程序") || value.startsWith("已保存并提交休息指令");
	}
	function createTerminalLog({ getRows, setRows, now = Date.now, limit = 600 }) {
		let sequence = 0;
		const positions = /* @__PURE__ */ new Map();
		function row(text, direction, at, fields = {}) {
			const parsed = typeof at === "string" ? Date.parse(at) : NaN;
			const timestamp = Number.isFinite(parsed) ? parsed : now();
			const date = new Date(timestamp);
			const order = ++sequence;
			return {
				id: `local:${order}`,
				text,
				direction,
				timestamp,
				order,
				at: `${date.toLocaleTimeString("zh-CN", { hour12: false })}.${String(date.getMilliseconds()).padStart(3, "0")}`,
				...fields
			};
		}
		function append(entries) {
			if (!entries.length) return;
			setRows([...getRows(), ...entries].sort((left, right) => left.timestamp - right.timestamp || left.order - right.order).slice(-limit));
		}
		function log(text, direction = "system", at) {
			if (isSuppressedNotice(text)) return;
			append([row(text, direction, at)]);
		}
		function receive(entries, { sessionId = "legacy" } = {}) {
			let position = positions.get(sessionId) || 0;
			const accepted = [];
			for (const entry of [...entries].sort((left, right) => left.seq - right.seq)) {
				if (!Number.isSafeInteger(entry.seq) || entry.seq <= position) continue;
				position = entry.seq;
				if (isSuppressedNotice(entry.text)) continue;
				if (entry.source === "poll" && !terminalAlert(entry.direction, entry.text)) continue;
				accepted.push(row(entry.text, entry.direction, entry.at, {
					id: `${sessionId}:${entry.seq}`,
					sessionId,
					seq: entry.seq,
					source: entry.source,
					transactionId: entry.transaction_id
				}));
			}
			positions.set(sessionId, position);
			if (positions.size > 16) positions.delete(positions.keys().next().value);
			append(accepted);
		}
		return {
			log,
			receive,
			clear: () => setRows([])
		};
	}
	// ../../test/cs/source/workbenchIdentity.mjs
	function workbenchName(edition, backendName = "") {
		return backendName ? `${backendName}${edition === "ros2" ? "ROS版" : "普通版"}` : `${edition === "ros2" ? "ROS 2 版" : "普通版"}`;
	}
	function readyNotice(edition, backendName = "", runtime = "") {
		if (runtime === "offline_preview") return "模拟工作台已就绪，仅使用本地演示数据";
		if (!runtime) return "";
		return `${workbenchName(edition, backendName)}工作台已就绪，请连接设备`;
	}
	// ../../test/cs/source/useWorkbench.js
	function useWorkbench(edition, backendName = "") {
		const state = /* @__PURE__ */ reactive({
			status: {},
			health: {},
			task: null,
			busy: false,
			serviceOffline: false,
			logs: [],
			faultSnapshot: null,
			statusChannel: "connecting",
			commands: []
		});
		const connection = /* @__PURE__ */ reactive({
			port: "",
			baudrate: 115200,
			ports: [],
			phase: "",
			scanning: false,
			scanned: false,
			scanFailed: false
		});
		const connectionControls = computed(() => connectionPolicy(state.status, connection, state.busy || state.serviceOffline));
		const portIssue = computed(() => {
			if (state.serviceOffline) return {
				label: "服务离线",
				title: "后端服务未连接"
			};
			if (state.status.bridge_online === false) return {
				label: "桥离线",
				title: state.status.last_error || "ROS 2 适配节点未连接"
			};
			if (connection.scanFailed) return {
				label: "扫描失败",
				title: "端口扫描失败，请刷新端口"
			};
			if (!connection.scanned) return {
				label: "识别中",
				title: "正在识别设备端口"
			};
			if (connection.ports.length) return null;
			return {
				label: "未识别",
				title: edition === "ros2" ? "ROS 未识别到主控，请检查 USB 是否已连接到虚拟机" : "本机未识别到主控，请检查 USB 连接"
			};
		});
		const dialog = /* @__PURE__ */ ref(null);
		const confirmed = /* @__PURE__ */ ref(false);
		const controlBusy = /* @__PURE__ */ ref(false);
		const commandConfirmation = createCommandConfirmation();
		let confirmResolve;
		let lastFaultKey = "";
		const ready = computed(() => !state.serviceOffline && state.status.connected && !state.busy && !controlBusy.value);
		const canMove = computed(() => ready.value && movementAllowed(state.status));
		const controls = computed(() => controlState(state.status, state.task));
		const robotName = computed(() => robotStateName(state.status, state.task));
		const statusChannelLabel = computed(() => state.health.runtime === "offline_preview" ? "本地模拟" : channelLabel(state.statusChannel));
		const terminalLog = createTerminalLog({
			getRows: () => state.logs,
			setRows: (rows) => {
				state.logs = rows;
			}
		});
		const log = terminalLog.log;
		const clearLogs = terminalLog.clear;
		let loadingCommands = false;
		let commandError = false;
		let readyNoticeLogged = false;
		async function loadCommands() {
			if (loadingCommands || state.commands.length) return;
			loadingCommands = true;
			try {
				const result = await request("/device/commands");
				if (!Array.isArray(result.commands) || !result.commands.length) throw new Error("命令目录为空");
				state.commands = result.commands.filter((item) => !["!TEACH_ON", "!TEACH_DRAG"].includes(item.name));
				if (commandError) log("命令补全已恢复");
				commandError = false;
			} catch (error) {
				if (!commandError) log("命令补全暂不可用：" + error.message, "warning");
				commandError = true;
			} finally {
				loadingCommands = false;
			}
		}
		function updateStatus(status) {
			if (state.status.log_session_id && !sameDevice(state.status, status)) commandConfirmation.clear();
			if (dialog.value && !sameDevice(state.status, status)) {
				finishConfirm(false);
				log("设备连接已变化，已取消本次确认", "warning");
			}
			const bridgeWasOffline = state.status.bridge_online === false;
			state.status = status;
			if (!bridgeWasOffline && status.bridge_online === false) deviceConnection.invalidatePorts();
			if (bridgeWasOffline && status.bridge_online === true) checkVisiblePorts();
			syncConnectionStatus(connection, status);
			const fault = activeFault(status);
			if (fault && fault.key !== lastFaultKey) {
				log(fault.title, status.requires_reconnect ? "warning" : "error");
				state.faultSnapshot = makeFaultSnapshot(edition, status, state.task, state.logs);
			}
			lastFaultKey = fault?.key || "";
		}
		const updates = createStatusUpdates({
			request,
			onStatus: updateStatus,
			onTask: (task) => {
				state.task = task;
			},
			onHealth: (health) => {
				state.health = health;
				if (!readyNoticeLogged) {
					const notice = readyNotice(edition, backendName, health.runtime);
					if (notice) {
						log(notice);
						readyNoticeLogged = true;
					}
				}
				if (commandError) loadCommands();
			},
			onLogs: terminalLog.receive,
			onError: (message) => {
				if (!state.serviceOffline) {
					log(message, "error");
					deviceConnection.invalidatePorts();
				}
				state.serviceOffline = true;
			},
			onRecovered: () => {
				const wasOffline = state.serviceOffline;
				if (wasOffline) log("后端服务连接已恢复");
				state.serviceOffline = false;
				if (wasOffline) checkVisiblePorts();
			},
			onChannel: (value) => {
				state.statusChannel = value;
			},
			getTask: () => state.task
		});
		const refresh = updates.refresh;
		async function perform(action) {
			if (state.busy) return;
			state.busy = true;
			try {
				const result = await action();
				if (result?.task_id) state.task = await request(`/tasks/${result.task_id}`);
				await refresh();
				return result;
			} catch (error) {
				log(error.message, "error");
				return null;
			} finally {
				state.busy = false;
			}
		}
		function confirm(title, message, action = "确认执行", checkLabel = "我已核对现场条件，可以执行", requiresCheck = true) {
			if (dialog.value) return Promise.resolve(false);
			confirmed.value = !requiresCheck;
			dialog.value = {
				title,
				message,
				action,
				checkLabel,
				requiresCheck
			};
			return new Promise((resolve) => {
				confirmResolve = resolve;
			});
		}
		function finishConfirm(accepted) {
			dialog.value = null;
			confirmResolve?.(accepted);
			confirmResolve = null;
		}
		async function confirmCommand(title, message, action = "确认执行", checkLabel = "我已核对现场条件，可以执行") {
			if (commandConfirmation.active(state.status)) return true;
			return confirm(title, message, action, checkLabel);
		}
		function markCommandConfirmed() {
			commandConfirmation.grant(state.status);
		}
		function touchCommandConfirmation() {
			commandConfirmation.touch(state.status);
		}
		const deviceConnection = createDeviceConnection({
			connection,
			getStatus: () => state.status,
			isBusy: () => state.busy,
			request,
			perform,
			applyStatus: updates.applyDeviceStatus,
			refreshStatus: updates.refreshDeviceStatus,
			confirm,
			resetLogs: updates.resetLogs
		});
		const scan = deviceConnection.scan;
		const connect = deviceConnection.toggle;
		let portTimer;
		function checkVisiblePorts() {
			if (document.hidden || state.serviceOffline || controlBusy.value || dialog.value || state.health.runtime === "offline_preview") return;
			deviceConnection.checkPorts();
		}
		async function command(value, label = "设备操作") {
			const action = controlAction(value);
			if (action) return control(action);
			const before = state.status;
			const issue = commandIssue(before, value);
			if (issue) return log(value + "：" + issue, "warning");
			if (!ready.value) return;
			const query = isQuery(value);
			const confirmationNeeded = needsCommandConfirmation(value);
			if (confirmationNeeded) {
				if (!await confirmCommand("确认" + label, commandPrompt(value))) return;
				if (!ready.value || !sameDevice(before, state.status) || commandIssue(state.status, value)) return log("设备状态已变化，已取消本次命令", "warning");
			}
			const result = await perform(() => request("/device/command", "POST", {
				command: value,
				confirmed: !query
			}));
			if (result !== null && result !== void 0) {
				if (confirmationNeeded) markCommandConfirmed();
				else if (!query) touchCommandConfirmation();
			}
			return result;
		}
		async function control(value) {
			if (value === "stop") {
				try {
					if (!state.status.simulation || state.health.runtime === "offline_preview") await request("/device/command", "POST", {
						command: "!STOP",
						confirmed: true
					});
					else if (state.status.active_task_id) {
						const result = await request(`/tasks/${state.status.active_task_id}/control`, "POST", { command: "stop" });
						log(result.message);
					}
					await refresh();
				} catch (error) {
					log(error.message, "error");
				}
				return;
			}
			if (controlBusy.value) return;
			controlBusy.value = true;
			try {
				const identifier = state.status.active_task_id || null;
				if (value === "resume") {
					const before = state.status;
					const emergency = controls.value.emergency;
					if (!await confirm(emergency ? "解除急停" : "继续已暂停动作", emergency ? "请核对故障已处理、手已离开运动区且没有残留动作或队列。解除急停不等于重新开始程序；程序不会自动重放。" : "将继续当前暂停的动作或任务，请确认已松手且运动区域安全。")) return;
					if (!sameDevice(before, state.status) || controls.value.emergency !== emergency || (state.status.active_task_id || null) !== identifier) throw new Error("设备状态已变化，本次未发送恢复指令，请重新核对");
				}
				const result = identifier ? await request(`/tasks/${identifier}/control`, "POST", { command: value }) : await request("/device/command", "POST", {
					command: value === "pause" ? "!PAUSE" : "!RESUME",
					confirmed: true
				});
				if (state.status.simulation) log(result.message);
				await refresh();
			} catch (error) {
				log(error.message, "error");
			} finally {
				controlBusy.value = false;
			}
		}
		function exportLogs() {
			const blob = new Blob([state.logs.map((row) => `${new Date(row.timestamp).toISOString()}\t${row.direction}\t${row.text}`).join("\n")], { type: "text/plain;charset=utf-8" });
			const link = document.createElement("a");
			link.href = URL.createObjectURL(blob);
			link.download = `机械臂终端日志-${(/* @__PURE__ */ new Date()).toISOString().slice(0, 10)}.txt`;
			link.click();
			URL.revokeObjectURL(link.href);
		}
		function exportFault() {
			if (!state.faultSnapshot) return;
			const blob = new Blob([JSON.stringify(state.faultSnapshot, null, 2)], { type: "application/json;charset=utf-8" });
			const link = document.createElement("a");
			const url = URL.createObjectURL(blob);
			link.href = url;
			link.download = `机械臂故障快照-${edition === "ros2" ? "ROS2版" : "普通版"}-${Date.now()}.json`;
			link.click();
			setTimeout(() => URL.revokeObjectURL(url), 1e3);
		}
		onMounted(() => {
			updates.start();
			scan();
			loadCommands();
			document.addEventListener("visibilitychange", checkVisiblePorts);
			portTimer = setInterval(checkVisiblePorts, 5e3);
		});
		onUnmounted(() => {
			clearInterval(portTimer);
			document.removeEventListener("visibilitychange", checkVisiblePorts);
			updates.stop();
			finishConfirm(false);
		});
		return {
			state,
			connection,
			connectionControls,
			portIssue,
			dialog,
			confirmed,
			controlBusy,
			controls,
			ready,
			canMove,
			robotName,
			statusChannelLabel,
			log,
			clearLogs,
			refresh,
			refreshDeviceStatus: updates.refreshDeviceStatus,
			perform,
			confirm,
			confirmCommand,
			markCommandConfirmed,
			touchCommandConfirmation,
			finishConfirm,
			scan,
			connect,
			command,
			control,
			exportLogs,
			exportFault
		};
	}
	// ../../test/cs/source/ConnectionToolbar/ConnectionToolbar.js?vue&type=script&src=true&lang.js
	var ConnectionToolbar_js_vue_type_script_src_true_lang_default = /* @__PURE__ */ defineComponent({
		name: "ConnectionToolbar",
		props: { bench: {
			type: Object,
			required: true
		} },
		setup({ bench }) {
			const baudRates = [
				1200,
				2400,
				4800,
				9600,
				19200,
				38400,
				57600,
				115200,
				230400,
				460800,
				921600
			];
			const emptyLabel = computed(() => bench.portIssue.value?.label);
			const port = computed(() => bench.portIssue.value ? null : bench.connection.ports[0]);
			const portLabel = computed(() => port.value?.device.replace(/^\/dev\/tty(?=(?:ACM|USB)\d+$)/i, "").replace(/^\/dev\//, ""));
			const portTitle = computed(() => {
				const item = port.value;
				if (!item) return bench.portIssue.value?.title;
				return item.description && item.description !== "n/a" ? item.device + " · " + item.description : item.device;
			});
			const connected = computed(() => bench.state.status.connected === true);
			const robotState = computed(() => {
				const status = bench.state.status;
				if (!connected.value) return "离线";
				if (bench.controls.value.emergency) return "急停";
				if (status.fault && !["none", "unknown"].includes(status.fault)) return "故障";
				if (status.requires_review) return "待核对";
				if (bench.controls.value.pending) return "暂停中";
				if (bench.controls.value.paused) return "暂停";
				if (status.teaching || status.active_task_id || status.active) return "工作";
				if (status.enabled === true) return "使能";
				return status.enabled === false ? "失能" : "待机";
			});
			return {
				baudRates,
				port,
				portLabel,
				portTitle,
				emptyLabel,
				policy: bench.connectionControls,
				connected,
				robotState
			};
		}
	});
	// ../../test/cs/pages/ConnectionToolbar/page.html?vue&type=template&src=true&lang.js
	var _hoisted_1$6 = {
		class: "connection-toolbar",
		role: "group",
		"aria-label": "设备连接与控制"
	};
	var _hoisted_2$6 = { class: "toolbar-port-group" };
	var _hoisted_3$5 = ["title", "disabled"];
	var _hoisted_4$5 = ["value"];
	var _hoisted_5$5 = ["value"];
	var _hoisted_6$5 = ["disabled"];
	var _hoisted_7$5 = { class: "toolbar-baud-group" };
	var _hoisted_8$4 = ["disabled"];
	var _hoisted_9$4 = ["value"];
	var _hoisted_10$4 = {
		class: "toolbar-actions",
		"aria-label": "设备操作"
	};
	var _hoisted_11$4 = [
		"aria-busy",
		"aria-pressed",
		"disabled"
	];
	var _hoisted_12$4 = { class: "toolbar-button-code" };
	var _hoisted_13$4 = ["title"];
	var _hoisted_14$4 = {
		class: "toolbar-status-group",
		role: "group",
		"aria-label": "连接状态与机械臂状态"
	};
	var _hoisted_15$3 = { class: "toolbar-status-card" };
	var _hoisted_16$3 = { class: "toolbar-status-card" };
	var _hoisted_17$3 = ["title"];
	function render$5(_ctx, _cache, $props, $setup, $data, $options) {
		return openBlock(), createElementBlock("div", _hoisted_1$6, [
			createBaseVNode("div", _hoisted_2$6, [
				_cache[7] || (_cache[7] = createBaseVNode("label", {
					class: "toolbar-field-label",
					for: "formal-device-port"
				}, "端口", -1)),
				withDirectives(createBaseVNode("select", {
					id: "formal-device-port",
					"onUpdate:modelValue": _cache[0] || (_cache[0] = ($event) => _ctx.bench.connection.port = $event),
					class: "toolbar-port-select",
					title: _ctx.portTitle,
					"aria-label": "设备端口",
					disabled: !_ctx.policy.canEdit
				}, [_ctx.port ? (openBlock(), createElementBlock("option", {
					key: 0,
					value: _ctx.port.device
				}, toDisplayString(_ctx.portLabel), 9, _hoisted_4$5)) : (openBlock(), createElementBlock("option", {
					key: 1,
					value: _ctx.bench.connection.port,
					disabled: ""
				}, toDisplayString(_ctx.emptyLabel), 9, _hoisted_5$5))], 8, _hoisted_3$5), [[vModelSelect, _ctx.bench.connection.port]]),
				createBaseVNode("button", {
					type: "button",
					class: normalizeClass(["toolbar-refresh-button", { "is-refreshing": _ctx.bench.connection.scanning }]),
					disabled: !_ctx.policy.canScan,
					"aria-label": "刷新端口",
					onClick: _cache[1] || (_cache[1] = (...args) => _ctx.bench.scan && _ctx.bench.scan(...args))
				}, toDisplayString(_ctx.bench.connection.scanning ? "扫描" : "刷新"), 11, _hoisted_6$5)
			]),
			createBaseVNode("label", _hoisted_7$5, [_cache[8] || (_cache[8] = createBaseVNode("span", { class: "toolbar-field-label" }, "波特率", -1)), withDirectives(createBaseVNode("select", {
				"onUpdate:modelValue": _cache[2] || (_cache[2] = ($event) => _ctx.bench.connection.baudrate = $event),
				name: "baudrate",
				"aria-label": "波特率",
				disabled: !_ctx.policy.canEdit
			}, [(openBlock(true), createElementBlock(Fragment, null, renderList(_ctx.baudRates, (rate) => {
				return openBlock(), createElementBlock("option", {
					key: rate,
					value: rate
				}, toDisplayString(rate), 9, _hoisted_9$4);
			}), 128))], 8, _hoisted_8$4), [[
				vModelSelect,
				_ctx.bench.connection.baudrate,
				void 0,
				{ number: true }
			]])]),
			createBaseVNode("div", _hoisted_10$4, [
				createBaseVNode("button", {
					type: "button",
					class: normalizeClass(["toolbar-button toolbar-button--connect", { "is-connected": _ctx.policy.attached }]),
					"aria-busy": Boolean(_ctx.bench.connection.phase),
					"aria-pressed": _ctx.policy.attached,
					disabled: !_ctx.policy.canToggle,
					onClick: _cache[3] || (_cache[3] = (...args) => _ctx.bench.connect && _ctx.bench.connect(...args))
				}, [createBaseVNode("span", _hoisted_12$4, toDisplayString(_ctx.policy.attached ? "DISCONNECT" : "CONNECT"), 1), createBaseVNode("span", null, toDisplayString(_ctx.policy.label), 1)], 10, _hoisted_11$4),
				createBaseVNode("button", {
					type: "button",
					class: "toolbar-button toolbar-button--stop",
					onClick: _cache[4] || (_cache[4] = ($event) => _ctx.bench.control("stop"))
				}, [_cache[9] || (_cache[9] = createBaseVNode("span", { class: "toolbar-button-code" }, "!STOP", -1)), createBaseVNode("span", null, toDisplayString(_ctx.bench.state.status.simulation ? "停止模拟" : "软件急停"), 1)]),
				createBaseVNode("button", {
					type: "button",
					class: "toolbar-button toolbar-button--pause",
					onClick: _cache[5] || (_cache[5] = ($event) => _ctx.bench.control("pause"))
				}, [..._cache[10] || (_cache[10] = [createBaseVNode("span", { class: "toolbar-button-code" }, "!PAUSE", -1), createBaseVNode("span", null, "暂停", -1)])]),
				createBaseVNode("button", {
					type: "button",
					class: "toolbar-button toolbar-button--resume",
					title: _ctx.bench.controls.value.resumeTitle,
					onClick: _cache[6] || (_cache[6] = ($event) => _ctx.bench.control("resume"))
				}, [_cache[11] || (_cache[11] = createBaseVNode("span", { class: "toolbar-button-code" }, "!RESUME", -1)), createBaseVNode("span", null, toDisplayString(_ctx.bench.controls.value.resumeLabel || "恢复运行"), 1)], 8, _hoisted_13$4)
			]),
			createBaseVNode("div", _hoisted_14$4, [createBaseVNode("div", _hoisted_15$3, [_cache[12] || (_cache[12] = createBaseVNode("span", null, "连接状态", -1)), createBaseVNode("span", { class: normalizeClass(["toolbar-status-value", { "is-connected": _ctx.connected }]) }, toDisplayString(_ctx.connected ? "已连接" : "未连接"), 3)]), createBaseVNode("div", _hoisted_16$3, [_cache[13] || (_cache[13] = createBaseVNode("span", null, "机械臂状态", -1)), createBaseVNode("span", {
				class: normalizeClass(["toolbar-status-value", {
					"is-arm-stopped": [
						"急停",
						"故障",
						"待核对"
					].includes(_ctx.robotState),
					"is-arm-paused": ["暂停", "暂停中"].includes(_ctx.robotState),
					"is-arm-enabled": ["使能", "工作"].includes(_ctx.robotState),
					"is-arm-disabled": _ctx.robotState === "失能"
				}]),
				title: _ctx.bench.robotName.value
			}, toDisplayString(_ctx.robotState), 11, _hoisted_17$3)])])
		]);
	}
	// \0plugin-vue:export-helper
	var _plugin_vue_export_helper_default = (sfc, props) => {
		const target = sfc.__vccOpts || sfc;
		for (const [key, val] of props) target[key] = val;
		return target;
	};
	// ../../test/cs/source/ConnectionToolbar/ConnectionToolbar.vue
	var ConnectionToolbar_default = /*#__PURE__*/ _plugin_vue_export_helper_default(ConnectionToolbar_js_vue_type_script_src_true_lang_default, [["render", render$5], ["__file", "D:/Desktop/t3/test/cs/source/ConnectionToolbar/ConnectionToolbar.vue"]]);
	// ../../test/cs/source/MotionCommandLayout/NodeSelect.vue
	var _sfc_main = {
		__name: "NodeSelect",
		props: /*@__PURE__*/ mergeModels({
			nodes: {
				type: Array,
				required: true
			},
			includeReference: Boolean
		}, {
			"modelValue": {
				type: String,
				required: true
			},
			"modelModifiers": {}
		}),
		emits: ["update:modelValue"],
		setup(__props, { expose: __expose }) {
			__expose();
			const __returned__ = { selection: useModel(__props, "modelValue") };
			Object.defineProperty(__returned__, "__isScriptSetup", {
				enumerable: false,
				value: true
			});
			return __returned__;
		}
	};
	var _hoisted_1$5 = {
		key: 0,
		value: "0"
	};
	var _hoisted_2$5 = ["value"];
	function _sfc_render(_ctx, _cache, $props, $setup, $data, $options) {
		return withDirectives((openBlock(), createElementBlock("select", {
			"onUpdate:modelValue": _cache[0] || (_cache[0] = ($event) => $setup.selection = $event),
			class: "motion-command-select"
		}, [
			_cache[1] || (_cache[1] = createBaseVNode("option", { value: "all" }, "ALL", -1)),
			$props.includeReference ? (openBlock(), createElementBlock("option", _hoisted_1$5, "REF")) : createCommentVNode("v-if", true),
			(openBlock(true), createElementBlock(Fragment, null, renderList($props.nodes, (node) => {
				return openBlock(), createElementBlock("option", {
					key: node,
					value: String(node)
				}, "J" + toDisplayString(node), 9, _hoisted_2$5);
			}), 128))
		], 512)), [[vModelSelect, $setup.selection]]);
	}
	var NodeSelect_default = /*#__PURE__*/ _plugin_vue_export_helper_default(_sfc_main, [["render", _sfc_render], ["__file", "D:/Desktop/t3/test/cs/source/MotionCommandLayout/NodeSelect.vue"]]);
	// ../../test/cs/source/MotionCommandLayout/MotionCommandLayout.js?vue&type=script&src=true&lang.js
	var nodes = [
		1,
		2,
		3,
		4,
		5,
		6,
		7
	];
	var MotionCommandLayout_js_vue_type_script_src_true_lang_default = {
		name: "MotionCommandLayout",
		components: { NodeSelect: NodeSelect_default },
		props: { bench: {
			type: Object,
			required: true
		} },
		computed: {
			currentMax() {
				return currentLimit(this.limitNode);
			},
			canQuery() {
				return this.bench.ready.value;
			},
			canWrite() {
				return this.canRun("#SETLIMIT");
			},
			maintenanceHint() {
				return commandIssue(this.bench.state.status, "#SETLIMIT");
			},
			rgbEnabled() {
				const { connected, rgb_enabled } = this.bench.state.status;
				return connected && typeof rgb_enabled === "boolean" ? rgb_enabled : null;
			},
			reportedMode() {
				const { connected, rgb_mode } = this.bench.state.status;
				return connected && Number.isInteger(rgb_mode) && this.rgbModes[rgb_mode] ? rgb_mode : null;
			},
			rgbHint() {
				const enabled = this.rgbEnabled === null ? "开关未知" : this.rgbEnabled ? "开启" : "关闭";
				const mode = this.reportedMode === null ? "模式未知" : this.rgbModes[this.reportedMode].label;
				return ["设备回读：" + enabled + "，" + mode, this.maintenanceHint].filter(Boolean).join("；");
			}
		},
		watch: {
			currentMax(max) {
				if (this.limitValues.current > max) this.limitValues.current = "";
			},
			reportedMode: {
				immediate: true,
				handler(value) {
					if (value !== null) this.rgbMode = value;
				}
			},
			"bench.state.status.log_session_id"() {
				this.rgbMode = this.reportedMode ?? 11;
			}
		},
		data() {
			return {
				nodes,
				commandMode: 1,
				commandModes: [
					{
						value: 1,
						label: "顺序点位"
					},
					{
						value: 2,
						label: "可中断点位"
					},
					{
						value: 3,
						label: "连续轨迹"
					},
					{
						value: 4,
						label: "电机调参"
					}
				],
				statusCommands: [
					{
						label: "系统状态",
						command: "#STATUS"
					},
					{
						label: "关节位置",
						command: "#GETJPOS"
					},
					{
						label: "笛卡尔位姿",
						command: "#GETLPOS"
					},
					{
						label: "当前速度",
						command: "#GETSPEED"
					},
					{
						label: "查询命令模式",
						command: "#GETCMDMODE"
					}
				],
				armCommands: [
					{
						command: "!START",
						label: "启动",
						action: "启动机械臂",
						tone: "success"
					},
					{
						command: "!CLOSE",
						label: "休息",
						action: "休息并失能",
						tone: "danger"
					},
					{
						command: "!HOME",
						label: "工作姿态"
					},
					{
						command: "!RESET",
						label: "回零姿态"
					},
					{
						command: "!HD_EN",
						label: "手爪使能",
						action: "使能手爪"
					},
					{
						command: "!HD_DIS",
						label: "手爪失能",
						action: "失能手爪"
					}
				],
				offsetNode: "all",
				rebootNode: "all",
				handCurrent: .5,
				limitNode: "all",
				pidNode: "all",
				pidMax,
				limitValues: {
					acc: 10,
					speed: 5,
					current: .5
				},
				longAcceleration: false,
				pidValues: {
					kp: 30,
					ki: 0,
					kd: 20,
					kv: 0
				},
				limitQuery: {
					node: "all",
					parameter: ""
				},
				pidQuery: {
					node: "all",
					parameter: ""
				},
				onlineNode: "all",
				rgbMode: 11,
				rgbModes: [
					{
						value: 0,
						label: "关闭"
					},
					{
						value: 1,
						label: "红色"
					},
					{
						value: 2,
						label: "橙色"
					},
					{
						value: 3,
						label: "黄色"
					},
					{
						value: 4,
						label: "绿色"
					},
					{
						value: 5,
						label: "青色"
					},
					{
						value: 6,
						label: "蓝色"
					},
					{
						value: 7,
						label: "紫色"
					},
					{
						value: 8,
						label: "自定义"
					},
					{
						value: 9,
						label: "彩虹"
					},
					{
						value: 10,
						label: "呼吸灯"
					},
					{
						value: 11,
						label: "自动模式"
					}
				],
				rgb: {
					r: 80,
					g: 200,
					b: 120
				}
			};
		},
		methods: {
			reject(command, message) {
				this.bench.log(command + "：" + message, "error");
			},
			canRun(command) {
				return this.canQuery && commandButtonEnabled(this.bench.state.status, command);
			},
			run(command, label) {
				return this.bench.command(command, label);
			},
			async runForNodes(command, selection, parameters, label) {
				if (!this.canRun(command)) return;
				const { bench } = this;
				const targets = selection === "all" ? nodes : [Number(selection)];
				const query = isQuery(command);
				const before = bench.state.status;
				const confirmationNeeded = needsCommandConfirmation(command);
				if (confirmationNeeded && !await bench.confirmCommand("确认" + label, `节点：J${targets.join("、J")}。参数：${parameters}。若中途失败，将停止后续写入，已成功写入的节点保留结果。`)) return;
				const result = await bench.perform(async () => {
					let result;
					for (const node of targets) {
						const status = query ? bench.state.status : await request("/status");
						const issue = commandIssue(status, command);
						if (issue) throw new Error("J" + node + "：" + issue);
						if (!sameDevice(before, status) || !sameDevice(before, bench.state.status) || bench.controlBusy.value) throw new Error(`设备状态已变化，已停止从 J${node} 开始的后续操作`);
						result = await request("/device/command", "POST", {
							command: `${command} ${node} ${parameters}`,
							confirmed: !query
						});
						if (result.verified === false) throw new Error("J" + node + " 写入结果未核实，已停止后续操作");
					}
					return result;
				});
				if (result !== null && result !== void 0) {
					if (confirmationNeeded) bench.markCommandConfirmed();
					else if (!query) bench.touchCommandConfirmation();
				}
				return result;
			},
			setCommandMode() {
				this.run("#CMDMODE " + this.commandMode, "命令模式设置");
			},
			setHandCurrent() {
				if (!Number.isFinite(this.handCurrent) || this.handCurrent < .01 || this.handCurrent > 2) {
					this.reject("!HD_I", "手爪电流必须为 0.01～2 A");
					return;
				}
				this.run("!HD_I " + this.handCurrent, "手爪电流设置");
			},
			checkParameterInput({ target }) {
				if (target.type !== "number") return;
				if (target.validity.rangeOverflow || target.valueAsNumber < 0 || target.step === "1" && target.validity.stepMismatch) target.value = "";
			},
			setLimits() {
				const values = [
					this.limitValues.acc,
					this.limitValues.speed,
					this.limitValues.current
				];
				const issue = parameterIssue("#SETLIMIT", this.limitNode, values);
				if (issue) return this.reject("#SETLIMIT", issue);
				this.runForNodes("#SETLIMIT", this.limitNode, values.join(" "), "运动限制写入");
			},
			setPid() {
				const values = [
					this.pidValues.kp,
					this.pidValues.ki,
					this.pidValues.kd,
					this.pidValues.kv
				];
				const issue = parameterIssue("#SETPID", this.pidNode, values);
				if (issue) return this.reject("#SETPID", issue);
				this.runForNodes("#SETPID", this.pidNode, values.join(" "), "PID 参数写入");
			},
			queryParameter(command, values) {
				const label = command === "#GETLIMIT" ? "查询运动限制" : "查询 PID";
				if (!values.parameter) {
					this.run(command + " " + values.node, label);
					return;
				}
				this.runForNodes(command, values.node, values.parameter, label);
			},
			setRgb() {
				const values = [
					this.rgb.r,
					this.rgb.g,
					this.rgb.b
				];
				if (!values.every((value) => Number.isInteger(value) && value >= 0 && value <= 255)) {
					this.reject("!RGB_CUSTOM", "RGB 数值必须是 0～255 的整数");
					return;
				}
				this.run("!RGB_CUSTOM " + values.join(" "), "自定义灯光设置");
			}
		}
	};
	// ../../test/cs/pages/MotionCommandLayout/page.html?vue&type=template&src=true&lang.js
	var _hoisted_1$4 = {
		class: "motion-command-layout",
		role: "group",
		"aria-label": "运动控制命令"
	};
	var _hoisted_2$4 = {
		class: "motion-command-group motion-command-group--query",
		role: "group",
		"aria-label": "状态查询与命令模式"
	};
	var _hoisted_3$4 = ["disabled", "onClick"];
	var _hoisted_4$4 = { class: "motion-command-code" };
	var _hoisted_5$4 = { class: "motion-command-label" };
	var _hoisted_6$4 = { class: "motion-command-field motion-command-field--mode" };
	var _hoisted_7$4 = ["disabled", "title"];
	var _hoisted_8$3 = ["value"];
	var _hoisted_9$3 = {
		class: "motion-command-group motion-command-group--maintenance",
		role: "group",
		"aria-label": "零点标定与设备维护"
	};
	var _hoisted_10$3 = ["disabled"];
	var _hoisted_11$3 = { class: "motion-command-field" };
	var _hoisted_12$3 = ["disabled", "title"];
	var _hoisted_13$3 = ["disabled", "title"];
	var _hoisted_14$3 = ["disabled", "title"];
	var _hoisted_15$2 = { class: "motion-command-field" };
	var _hoisted_16$2 = ["disabled", "title"];
	var _hoisted_17$2 = { class: "motion-command-field motion-command-field--parameter-query" };
	var _hoisted_18$2 = ["disabled"];
	var _hoisted_19$2 = { class: "motion-command-field motion-command-field--parameter-query" };
	var _hoisted_20$2 = ["disabled"];
	var _hoisted_21$2 = ["disabled", "title"];
	var _hoisted_22$2 = {
		class: "motion-command-parameter",
		title: "电机限速：0～30 转/秒。运动指令的速度参数可填到 100。"
	};
	var _hoisted_23$1 = ["title"];
	var _hoisted_24$1 = ["max", "placeholder"];
	var _hoisted_25$1 = ["disabled", "title"];
	var _hoisted_26$1 = ["title"];
	var _hoisted_27$1 = [
		"onUpdate:modelValue",
		"name",
		"max",
		"placeholder",
		"aria-label"
	];
	var _hoisted_28$1 = {
		class: "motion-command-group motion-command-group--lighting",
		role: "group",
		"aria-label": "灯光和节点状态"
	};
	var _hoisted_29$1 = ["title"];
	var _hoisted_30$1 = ["disabled", "aria-pressed"];
	var _hoisted_31$1 = ["disabled", "aria-pressed"];
	var _hoisted_32$1 = { class: "motion-command-field motion-command-field--rgb-mode" };
	var _hoisted_33$1 = ["disabled"];
	var _hoisted_34$1 = ["value"];
	var _hoisted_35$1 = ["disabled", "title"];
	var _hoisted_36$1 = [
		"onUpdate:modelValue",
		"name",
		"aria-label"
	];
	var _hoisted_37$1 = { class: "motion-command-field motion-command-field--online" };
	var _hoisted_38$1 = ["disabled"];
	var _hoisted_39$1 = {
		class: "motion-command-group motion-command-group--arm",
		role: "group",
		"aria-label": "机械臂启停与姿态"
	};
	var _hoisted_40$1 = ["disabled", "onClick"];
	var _hoisted_41$1 = { class: "motion-command-code" };
	var _hoisted_42$1 = { class: "motion-command-label" };
	function render$4(_ctx, _cache, $props, $setup, $data, $options) {
		const _component_NodeSelect = resolveComponent("NodeSelect");
		return openBlock(), createElementBlock("div", _hoisted_1$4, [
			createBaseVNode("section", _hoisted_2$4, [(openBlock(true), createElementBlock(Fragment, null, renderList(_ctx.statusCommands, (item) => {
				return openBlock(), createElementBlock("button", {
					key: item.command,
					class: "motion-command-button",
					type: "button",
					disabled: !_ctx.canQuery,
					onClick: ($event) => _ctx.run(item.command)
				}, [createBaseVNode("span", _hoisted_4$4, toDisplayString(item.command), 1), createBaseVNode("span", _hoisted_5$4, toDisplayString(item.label), 1)], 8, _hoisted_3$4);
			}), 128)), createBaseVNode("div", _hoisted_6$4, [createBaseVNode("button", {
				class: "motion-command-button motion-command-button--accent",
				type: "button",
				disabled: !_ctx.canWrite,
				title: _ctx.maintenanceHint,
				onClick: _cache[0] || (_cache[0] = (...args) => _ctx.setCommandMode && _ctx.setCommandMode(...args))
			}, [..._cache[32] || (_cache[32] = [createBaseVNode("span", { class: "motion-command-code" }, "#CMDMODE", -1), createBaseVNode("span", { class: "motion-command-label" }, "命令模式", -1)])], 8, _hoisted_7$4), withDirectives(createBaseVNode("select", {
				"onUpdate:modelValue": _cache[1] || (_cache[1] = ($event) => _ctx.commandMode = $event),
				name: "command-mode",
				class: "motion-command-select",
				"aria-label": "命令模式"
			}, [(openBlock(true), createElementBlock(Fragment, null, renderList(_ctx.commandModes, (item) => {
				return openBlock(), createElementBlock("option", {
					key: item.value,
					value: item.value
				}, toDisplayString(item.value) + " · " + toDisplayString(item.label), 9, _hoisted_8$3);
			}), 128))], 512), [[
				vModelSelect,
				_ctx.commandMode,
				void 0,
				{ number: true }
			]])])]),
			createBaseVNode("section", _hoisted_9$3, [
				createBaseVNode("button", {
					class: "motion-command-button motion-command-button--success",
					type: "button",
					disabled: !_ctx.canRun("!CALIBRATION"),
					title: "使能后人工对齐 HOME，标定会重写零偏并运动",
					onClick: _cache[2] || (_cache[2] = ($event) => _ctx.run("!CALIBRATION", "零点标定"))
				}, [..._cache[33] || (_cache[33] = [createBaseVNode("span", { class: "motion-command-code" }, "!CALIB", -1), createBaseVNode("span", { class: "motion-command-label" }, "零点标定", -1)])], 8, _hoisted_10$3),
				createBaseVNode("div", _hoisted_11$3, [createBaseVNode("button", {
					class: "motion-command-button motion-command-button--accent",
					type: "button",
					disabled: !_ctx.canWrite,
					title: _ctx.maintenanceHint || "写入当前位置为零偏，J7 或全部节点会使手爪标定失效",
					onClick: _cache[3] || (_cache[3] = ($event) => _ctx.run("#OFFSET_J " + _ctx.offsetNode, "设置零点偏移"))
				}, [..._cache[34] || (_cache[34] = [createBaseVNode("span", { class: "motion-command-code" }, "#OFFSET", -1), createBaseVNode("span", { class: "motion-command-label" }, "设置偏移", -1)])], 8, _hoisted_12$3), createVNode(_component_NodeSelect, {
					modelValue: _ctx.offsetNode,
					"onUpdate:modelValue": _cache[4] || (_cache[4] = ($event) => _ctx.offsetNode = $event),
					nodes: _ctx.nodes,
					name: "offset-node",
					"aria-label": "偏移节点"
				}, null, 8, ["modelValue", "nodes"])]),
				createBaseVNode("button", {
					class: "motion-command-button",
					type: "button",
					disabled: !_ctx.canRun("!HD_ZERO"),
					title: _ctx.maintenanceHint || "手爪将自动开合并改写标定",
					onClick: _cache[5] || (_cache[5] = ($event) => _ctx.run("!HD_ZERO", "手爪标定"))
				}, [..._cache[35] || (_cache[35] = [createBaseVNode("span", { class: "motion-command-code" }, "!HD_ZERO", -1), createBaseVNode("span", { class: "motion-command-label" }, "手爪标定", -1)])], 8, _hoisted_13$3),
				createBaseVNode("form", {
					class: "motion-command-field motion-command-field--current",
					onSubmit: _cache[7] || (_cache[7] = withModifiers((...args) => _ctx.setHandCurrent && _ctx.setHandCurrent(...args), ["prevent"]))
				}, [
					createBaseVNode("button", {
						class: "motion-command-button motion-command-button--accent",
						type: "submit",
						disabled: !_ctx.canWrite,
						title: _ctx.maintenanceHint
					}, [..._cache[36] || (_cache[36] = [createBaseVNode("span", { class: "motion-command-code" }, "!HD_I", -1), createBaseVNode("span", { class: "motion-command-label" }, "电流", -1)])], 8, _hoisted_14$3),
					withDirectives(createBaseVNode("input", {
						"onUpdate:modelValue": _cache[6] || (_cache[6] = ($event) => _ctx.handCurrent = $event),
						name: "hand-current",
						class: "motion-command-input",
						"aria-label": "手爪电流",
						type: "number",
						min: "0.01",
						max: "2",
						step: "0.01"
					}, null, 512), [[
						vModelText,
						_ctx.handCurrent,
						void 0,
						{ number: true }
					]]),
					_cache[37] || (_cache[37] = createBaseVNode("span", { class: "motion-command-unit" }, "A", -1))
				], 32),
				createBaseVNode("div", _hoisted_15$2, [createBaseVNode("button", {
					class: "motion-command-button motion-command-button--danger",
					type: "button",
					disabled: !_ctx.canWrite,
					title: _ctx.maintenanceHint || "重启后需重新核对设备状态",
					onClick: _cache[8] || (_cache[8] = ($event) => _ctx.run(_ctx.rebootNode === "all" ? "#REBOOT" : "#REBOOT " + _ctx.rebootNode, "重启设备"))
				}, [..._cache[38] || (_cache[38] = [createBaseVNode("span", { class: "motion-command-code" }, "#REBOOT", -1), createBaseVNode("span", { class: "motion-command-label" }, "重启设备", -1)])], 8, _hoisted_16$2), createVNode(_component_NodeSelect, {
					modelValue: _ctx.rebootNode,
					"onUpdate:modelValue": _cache[9] || (_cache[9] = ($event) => _ctx.rebootNode = $event),
					nodes: _ctx.nodes,
					"include-reference": "",
					name: "reboot-node",
					"aria-label": "重启节点"
				}, null, 8, ["modelValue", "nodes"])]),
				createBaseVNode("div", _hoisted_17$2, [
					createBaseVNode("button", {
						class: "motion-command-button motion-command-button--accent",
						type: "button",
						disabled: !_ctx.canQuery,
						onClick: _cache[10] || (_cache[10] = ($event) => _ctx.queryParameter("#GETLIMIT", _ctx.limitQuery))
					}, [..._cache[39] || (_cache[39] = [createBaseVNode("span", { class: "motion-command-code" }, "#GETLIMIT", -1), createBaseVNode("span", { class: "motion-command-label" }, "查询运动限制", -1)])], 8, _hoisted_18$2),
					createVNode(_component_NodeSelect, {
						modelValue: _ctx.limitQuery.node,
						"onUpdate:modelValue": _cache[11] || (_cache[11] = ($event) => _ctx.limitQuery.node = $event),
						nodes: _ctx.nodes,
						name: "limit-query-node",
						"aria-label": "运动限制查询节点"
					}, null, 8, ["modelValue", "nodes"]),
					withDirectives(createBaseVNode("select", {
						"onUpdate:modelValue": _cache[12] || (_cache[12] = ($event) => _ctx.limitQuery.parameter = $event),
						name: "limit-query-parameter",
						class: "motion-command-select",
						"aria-label": "运动限制查询参数"
					}, [..._cache[40] || (_cache[40] = [
						createBaseVNode("option", {
							value: "",
							title: "全部参数"
						}, "ALL", -1),
						createBaseVNode("option", {
							value: "ACC",
							title: "加速度"
						}, "ACC", -1),
						createBaseVNode("option", {
							value: "SPEED",
							title: "速度"
						}, "SPD", -1),
						createBaseVNode("option", {
							value: "CURRENT",
							title: "电流"
						}, "CUR", -1)
					])], 512), [[vModelSelect, _ctx.limitQuery.parameter]])
				]),
				createBaseVNode("div", _hoisted_19$2, [
					createBaseVNode("button", {
						class: "motion-command-button motion-command-button--accent",
						type: "button",
						disabled: !_ctx.canQuery,
						onClick: _cache[13] || (_cache[13] = ($event) => _ctx.queryParameter("#GETPID", _ctx.pidQuery))
					}, [..._cache[41] || (_cache[41] = [createBaseVNode("span", { class: "motion-command-code" }, "#GETPID", -1), createBaseVNode("span", { class: "motion-command-label" }, "查询 PID", -1)])], 8, _hoisted_20$2),
					createVNode(_component_NodeSelect, {
						modelValue: _ctx.pidQuery.node,
						"onUpdate:modelValue": _cache[14] || (_cache[14] = ($event) => _ctx.pidQuery.node = $event),
						nodes: _ctx.nodes,
						name: "pid-query-node",
						"aria-label": "PID 查询节点"
					}, null, 8, ["modelValue", "nodes"]),
					withDirectives(createBaseVNode("select", {
						"onUpdate:modelValue": _cache[15] || (_cache[15] = ($event) => _ctx.pidQuery.parameter = $event),
						name: "pid-query-parameter",
						class: "motion-command-select",
						"aria-label": "PID 查询参数"
					}, [..._cache[42] || (_cache[42] = [
						createBaseVNode("option", { value: "" }, "ALL", -1),
						createBaseVNode("option", null, "KP", -1),
						createBaseVNode("option", null, "KI", -1),
						createBaseVNode("option", null, "KD", -1),
						createBaseVNode("option", null, "KV", -1)
					])], 512), [[vModelSelect, _ctx.pidQuery.parameter]])
				])
			]),
			createBaseVNode("section", {
				class: "motion-command-group motion-command-group--parameter-write",
				role: "group",
				"aria-label": "节点参数写入",
				onInputCapture: _cache[24] || (_cache[24] = (...args) => _ctx.checkParameterInput && _ctx.checkParameterInput(...args))
			}, [createBaseVNode("form", {
				class: "motion-command-field motion-command-field--parameter-set motion-command-field--limits",
				onSubmit: _cache[21] || (_cache[21] = withModifiers((...args) => _ctx.setLimits && _ctx.setLimits(...args), ["prevent"]))
			}, [
				createBaseVNode("button", {
					class: "motion-command-button motion-command-button--limit",
					type: "submit",
					disabled: !_ctx.canWrite,
					title: _ctx.maintenanceHint
				}, [..._cache[43] || (_cache[43] = [createBaseVNode("span", { class: "motion-command-code" }, "#SETLIMIT", -1), createBaseVNode("span", { class: "motion-command-label" }, "设置限制", -1)])], 8, _hoisted_21$2),
				createVNode(_component_NodeSelect, {
					modelValue: _ctx.limitNode,
					"onUpdate:modelValue": _cache[16] || (_cache[16] = ($event) => _ctx.limitNode = $event),
					nodes: _ctx.nodes,
					name: "limit-node",
					"aria-label": "运动限制写入节点"
				}, null, 8, ["modelValue", "nodes"]),
				createBaseVNode("label", {
					class: normalizeClass(["motion-command-parameter", { "motion-command-parameter--long": _ctx.longAcceleration }]),
					title: "ACC 电机加速度限制：0.00001953125～100 转/秒²；1000 是固件协议边界，不是应用上限"
				}, [
					_cache[44] || (_cache[44] = createBaseVNode("span", null, "ACC", -1)),
					withDirectives(createBaseVNode("input", {
						"onUpdate:modelValue": _cache[17] || (_cache[17] = ($event) => _ctx.limitValues.acc = $event),
						name: "limit-acceleration",
						type: "number",
						required: "",
						onInput: _cache[18] || (_cache[18] = ($event) => _ctx.longAcceleration = $event.target.value.length > 5),
						min: 1 / 51200,
						max: "100",
						step: "any",
						placeholder: "≤100",
						"aria-label": "电机加速度限制",
						"aria-describedby": "limit-acc-unit"
					}, null, 544), [[
						vModelText,
						_ctx.limitValues.acc,
						void 0,
						{ number: true }
					]]),
					_cache[45] || (_cache[45] = createBaseVNode("small", { id: "limit-acc-unit" }, "r/s²", -1))
				], 2),
				createBaseVNode("label", _hoisted_22$2, [
					_cache[46] || (_cache[46] = createBaseVNode("span", null, "SPD", -1)),
					withDirectives(createBaseVNode("input", {
						"onUpdate:modelValue": _cache[19] || (_cache[19] = ($event) => _ctx.limitValues.speed = $event),
						name: "limit-speed",
						type: "number",
						required: "",
						min: "0",
						max: "30",
						step: "0.1",
						placeholder: "≤30",
						"aria-label": "速度限制",
						"aria-describedby": "limit-speed-unit"
					}, null, 512), [[
						vModelText,
						_ctx.limitValues.speed,
						void 0,
						{ number: true }
					]]),
					_cache[47] || (_cache[47] = createBaseVNode("small", { id: "limit-speed-unit" }, "r/s", -1))
				]),
				createBaseVNode("label", {
					class: "motion-command-parameter",
					title: `电流上限：${_ctx.currentMax} A（J1～J3 为 2 A，J4～J7 和 ALL 为 1.2 A）`
				}, [
					_cache[48] || (_cache[48] = createBaseVNode("span", null, "CUR", -1)),
					withDirectives(createBaseVNode("input", {
						"onUpdate:modelValue": _cache[20] || (_cache[20] = ($event) => _ctx.limitValues.current = $event),
						name: "limit-current",
						type: "number",
						required: "",
						min: "0.001",
						max: _ctx.currentMax,
						step: "0.001",
						placeholder: "≤" + _ctx.currentMax,
						"aria-label": "电流限制",
						"aria-describedby": "limit-current-unit"
					}, null, 8, _hoisted_24$1), [[
						vModelText,
						_ctx.limitValues.current,
						void 0,
						{ number: true }
					]]),
					_cache[49] || (_cache[49] = createBaseVNode("small", { id: "limit-current-unit" }, "A", -1))
				], 8, _hoisted_23$1)
			], 32), createBaseVNode("form", {
				class: "motion-command-field motion-command-field--parameter-set",
				onSubmit: _cache[23] || (_cache[23] = withModifiers((...args) => _ctx.setPid && _ctx.setPid(...args), ["prevent"]))
			}, [
				createBaseVNode("button", {
					class: "motion-command-button motion-command-button--pid",
					type: "submit",
					disabled: !_ctx.canWrite,
					title: _ctx.maintenanceHint
				}, [..._cache[50] || (_cache[50] = [createBaseVNode("span", { class: "motion-command-code" }, "#SETPID", -1), createBaseVNode("span", { class: "motion-command-label" }, "设置 PID", -1)])], 8, _hoisted_25$1),
				createVNode(_component_NodeSelect, {
					modelValue: _ctx.pidNode,
					"onUpdate:modelValue": _cache[22] || (_cache[22] = ($event) => _ctx.pidNode = $event),
					nodes: _ctx.nodes,
					name: "pid-node",
					"aria-label": "PID 写入节点"
				}, null, 8, ["modelValue", "nodes"]),
				(openBlock(), createElementBlock(Fragment, null, renderList([
					"kp",
					"ki",
					"kd",
					"kv"
				], (key) => {
					return createBaseVNode("label", {
						key,
						class: "motion-command-parameter",
						title: `${key.toUpperCase()}：0～${_ctx.pidMax} 的整数`
					}, [createBaseVNode("span", null, toDisplayString(key.toUpperCase()), 1), withDirectives(createBaseVNode("input", {
						"onUpdate:modelValue": ($event) => _ctx.pidValues[key] = $event,
						name: `pid-${key}`,
						type: "number",
						required: "",
						min: "0",
						max: _ctx.pidMax,
						step: "1",
						placeholder: "≤" + _ctx.pidMax,
						"aria-label": key.toUpperCase()
					}, null, 8, _hoisted_27$1), [[
						vModelText,
						_ctx.pidValues[key],
						void 0,
						{ number: true }
					]])], 8, _hoisted_26$1);
				}), 64))
			], 32)], 32),
			createBaseVNode("section", _hoisted_28$1, [
				createBaseVNode("div", {
					class: "motion-command-field motion-command-field--light-mode",
					title: _ctx.rgbHint
				}, [
					createBaseVNode("button", {
						class: "motion-command-button motion-command-button--success",
						type: "button",
						disabled: !_ctx.canWrite,
						"aria-pressed": _ctx.rgbEnabled,
						onClick: _cache[25] || (_cache[25] = ($event) => _ctx.run("!RGB_ON", "打开灯光"))
					}, [..._cache[51] || (_cache[51] = [createBaseVNode("span", { class: "motion-command-code" }, "!RGB_ON", -1), createBaseVNode("span", { class: "motion-command-label" }, "打开灯光", -1)])], 8, _hoisted_30$1),
					createBaseVNode("button", {
						class: "motion-command-button",
						type: "button",
						disabled: !_ctx.canWrite,
						"aria-pressed": _ctx.rgbEnabled === null ? null : !_ctx.rgbEnabled,
						onClick: _cache[26] || (_cache[26] = ($event) => _ctx.run("!RGB_OFF", "关闭灯光"))
					}, [..._cache[52] || (_cache[52] = [createBaseVNode("span", { class: "motion-command-code" }, "!RGB_OFF", -1), createBaseVNode("span", { class: "motion-command-label" }, "关闭灯光", -1)])], 8, _hoisted_31$1),
					createBaseVNode("div", _hoisted_32$1, [createBaseVNode("button", {
						class: "motion-command-button motion-command-button--accent",
						type: "button",
						disabled: !_ctx.canWrite,
						onClick: _cache[27] || (_cache[27] = ($event) => _ctx.run("!RGB_MODE " + _ctx.rgbMode, "设置灯效模式"))
					}, [..._cache[53] || (_cache[53] = [createBaseVNode("span", { class: "motion-command-code" }, "!RGB_MODE", -1), createBaseVNode("span", { class: "motion-command-label" }, "设置模式", -1)])], 8, _hoisted_33$1), withDirectives(createBaseVNode("select", {
						"onUpdate:modelValue": _cache[28] || (_cache[28] = ($event) => _ctx.rgbMode = $event),
						name: "rgb-mode",
						class: "motion-command-select",
						"aria-label": "灯效模式"
					}, [(openBlock(true), createElementBlock(Fragment, null, renderList(_ctx.rgbModes, (mode) => {
						return openBlock(), createElementBlock("option", {
							key: mode.value,
							value: mode.value
						}, toDisplayString(mode.value) + ". " + toDisplayString(mode.label), 9, _hoisted_34$1);
					}), 128))], 512), [[
						vModelSelect,
						_ctx.rgbMode,
						void 0,
						{ number: true }
					]])])
				], 8, _hoisted_29$1),
				createBaseVNode("form", {
					class: "motion-command-field motion-command-field--custom-light",
					onSubmit: _cache[29] || (_cache[29] = withModifiers((...args) => _ctx.setRgb && _ctx.setRgb(...args), ["prevent"]))
				}, [createBaseVNode("button", {
					class: "motion-command-button motion-command-button--accent",
					type: "submit",
					disabled: !_ctx.canWrite,
					title: _ctx.rgbHint
				}, [..._cache[54] || (_cache[54] = [createBaseVNode("span", { class: "motion-command-code" }, "!RGB_CUSTOM", -1), createBaseVNode("span", { class: "motion-command-label" }, "自定义颜色", -1)])], 8, _hoisted_35$1), (openBlock(), createElementBlock(Fragment, null, renderList([
					"r",
					"g",
					"b"
				], (key, index) => {
					return createBaseVNode("label", {
						key,
						class: "motion-command-parameter"
					}, [createBaseVNode("span", null, toDisplayString(key.toUpperCase()), 1), withDirectives(createBaseVNode("input", {
						"onUpdate:modelValue": ($event) => _ctx.rgb[key] = $event,
						name: `rgb-${key}`,
						type: "number",
						min: "0",
						max: "255",
						step: "1",
						"aria-label": [
							"红色",
							"绿色",
							"蓝色"
						][index]
					}, null, 8, _hoisted_36$1), [[
						vModelText,
						_ctx.rgb[key],
						void 0,
						{ number: true }
					]])]);
				}), 64))], 32),
				createBaseVNode("div", _hoisted_37$1, [createBaseVNode("button", {
					class: "motion-command-button motion-command-button--success",
					type: "button",
					disabled: !_ctx.canQuery,
					onClick: _cache[30] || (_cache[30] = ($event) => _ctx.run(_ctx.onlineNode === "all" ? "#ONLINE" : "#ONLINE " + _ctx.onlineNode))
				}, [..._cache[55] || (_cache[55] = [createBaseVNode("span", { class: "motion-command-code" }, "#ONLINE", -1), createBaseVNode("span", { class: "motion-command-label" }, "查询节点", -1)])], 8, _hoisted_38$1), createVNode(_component_NodeSelect, {
					modelValue: _ctx.onlineNode,
					"onUpdate:modelValue": _cache[31] || (_cache[31] = ($event) => _ctx.onlineNode = $event),
					nodes: _ctx.nodes,
					name: "online-node",
					"aria-label": "在线查询节点"
				}, null, 8, ["modelValue", "nodes"])])
			]),
			createBaseVNode("section", _hoisted_39$1, [(openBlock(true), createElementBlock(Fragment, null, renderList(_ctx.armCommands, (item) => {
				return openBlock(), createElementBlock("button", {
					key: item.command,
					class: normalizeClass(["motion-command-button", item.tone && "motion-command-button--" + item.tone]),
					type: "button",
					disabled: !_ctx.canRun(item.command),
					onClick: ($event) => _ctx.run(item.command, item.action || item.label)
				}, [createBaseVNode("span", _hoisted_41$1, toDisplayString(item.command), 1), createBaseVNode("span", _hoisted_42$1, toDisplayString(item.label), 1)], 10, _hoisted_40$1);
			}), 128))])
		]);
	}
	// ../../test/cs/source/MotionCommandLayout/MotionCommandLayout.vue
	var MotionCommandLayout_default = /*#__PURE__*/ _plugin_vue_export_helper_default(MotionCommandLayout_js_vue_type_script_src_true_lang_default, [["render", render$4], ["__file", "D:/Desktop/t3/test/cs/source/MotionCommandLayout/MotionCommandLayout.vue"]]);
	// ../../test/cs/source/JointSliderPanel/JointSliderPanel.js?vue&type=script&src=true&lang.js
	var ranges = [...jointLimits, [0, 100]];
	function validPose(status) {
		return status.joints_deg?.length === 6 && status.joints_deg.every(Number.isFinite);
	}
	function validHand(status) {
		return status.hand_reference !== false && status.hand_online !== false && status.hand_calibrated !== false && Number.isFinite(status.hand_percent);
	}
	var JointSliderPanel_js_vue_type_script_src_true_lang_default = {
		name: "JointSliderPanel",
		props: { bench: {
			type: Object,
			required: true
		} },
		data() {
			return { draft: null };
		},
		computed: {
			canMove() {
				return this.bench.canMove.value && !this.bench.controlBusy.value;
			},
			caption() {
				const { status } = this.bench.state;
				if (!status.connected) return "J1-J7 · 未连接";
				if (this.draft) return "J" + this.draft.index + " · 目标值，松开后确认";
				if (status.hand_feedback_reason === "timeout") return "J7 · 开度反馈超时";
				if (status.hand_reference === false) {
					if (status.hand_online === false) return "J7 · 手爪离线";
					if (status.hand_calibrated === false) return "J7 · 手爪未标定";
					return "J7 · 启动时自动建立开度参考";
				}
				return "J1-J7 · 设备回读";
			},
			joints() {
				const { status } = this.bench.state;
				return ranges.map(([min, max], axis) => {
					const index = axis + 1;
					const known = status.connected && (index === 7 ? validHand(status) : validPose(status));
					const actual = index === 7 ? status.hand_percent : status.joints_deg?.[axis];
					return {
						index,
						min,
						max,
						value: this.draft?.index === index ? this.draft.value : known ? actual : null,
						initial: home[axis] ?? 0,
						available: this.canMove && known
					};
				});
			}
		},
		watch: { canMove(allowed) {
			if (!allowed) this.draft = null;
		} },
		methods: {
			formatValue({ index, value }) {
				if (!Number.isFinite(value)) return "—";
				return index === 7 ? value.toFixed(0) + "%" : value.toFixed(2) + "°";
			},
			async move(joint, value) {
				const { bench } = this;
				const { index, min, max } = joint;
				const session = bench.state.status.log_session_id;
				const hand = index === 7;
				try {
					if (!joint.available || !Number.isFinite(value) || value < min || value > max) return;
					const target = this.formatValue({
						index,
						value
					});
					const detail = hand ? "仅调节手爪开度" : "其余五轴保持最新回读位置，速度为 5";
					if (!await bench.confirmCommand("确认关节运动", `将 J${index} 调至 ${target}，${detail}。请确认路径与运动区域安全。`)) return;
					const result = await bench.perform(async () => {
						const status = await request("/status");
						const current = bench.state.status;
						if (!movementAllowed(status) || !movementAllowed(current) || bench.controlBusy.value || status.log_session_id !== session || current.log_session_id !== session) throw new Error("设备状态已变化，本次运动已取消");
						if (hand) {
							if (!validHand(status) || !Number.isInteger(value)) throw new Error("J7 开度或反馈无效，本次调节已取消");
							return request("/device/command", "POST", {
								command: "!HD_POS " + value,
								confirmed: true
							});
						}
						if (!validPose(status)) throw new Error("关节位置回读不完整，本次运动已取消");
						const point = newPoint();
						point.joints_deg = [...status.joints_deg];
						point.joints_deg[index - 1] = value;
						return request("/motion", "POST", point);
					});
					if (result !== null && result !== void 0) bench.markCommandConfirmed();
				} finally {
					this.draft = null;
				}
			}
		}
	};
	// ../../test/cs/pages/JointSliderPanel/page.html?vue&type=template&src=true&lang.js
	var _hoisted_1$3 = {
		class: "joint-slider-panel",
		"aria-label": "第四块关节滑动控制"
	};
	var _hoisted_2$3 = { class: "joint-slider-heading" };
	var _hoisted_3$3 = { class: "joint-slider-caption" };
	var _hoisted_4$3 = { class: "joint-slider-list" };
	var _hoisted_5$3 = { class: "joint-slider-name" };
	var _hoisted_6$3 = [
		"value",
		"name",
		"min",
		"max",
		"step",
		"disabled",
		"aria-label",
		"aria-valuetext",
		"onInput",
		"onChange"
	];
	var _hoisted_7$3 = { class: "joint-slider-value" };
	function render$3(_ctx, _cache, $props, $setup, $data, $options) {
		return openBlock(), createElementBlock("section", _hoisted_1$3, [createBaseVNode("header", _hoisted_2$3, [_cache[1] || (_cache[1] = createBaseVNode("span", null, "关节滑动控制", -1)), createBaseVNode("span", _hoisted_3$3, toDisplayString(_ctx.caption), 1)]), createBaseVNode("div", _hoisted_4$3, [(openBlock(true), createElementBlock(Fragment, null, renderList(_ctx.joints, (joint) => {
			return openBlock(), createElementBlock("label", {
				key: joint.index,
				class: "joint-slider-row"
			}, [
				createBaseVNode("span", _hoisted_5$3, "J" + toDisplayString(joint.index), 1),
				createBaseVNode("input", {
					value: joint.value ?? joint.initial,
					name: `joint-${joint.index}`,
					class: "joint-slider-range",
					type: "range",
					min: joint.min,
					max: joint.max,
					step: joint.index === 7 ? 1 : .1,
					disabled: !joint.available,
					"aria-label": "J" + joint.index + "滑动条",
					"aria-valuetext": _ctx.formatValue(joint),
					onInput: ($event) => _ctx.draft = {
						index: joint.index,
						value: $event.target.valueAsNumber
					},
					onPointercancel: _cache[0] || (_cache[0] = ($event) => _ctx.draft = null),
					onChange: ($event) => _ctx.move(joint, $event.target.valueAsNumber)
				}, null, 40, _hoisted_6$3),
				createBaseVNode("output", _hoisted_7$3, toDisplayString(_ctx.formatValue(joint)), 1)
			]);
		}), 128))])]);
	}
	// ../../test/cs/source/JointSliderPanel/JointSliderPanel.vue
	var JointSliderPanel_default = /*#__PURE__*/ _plugin_vue_export_helper_default(JointSliderPanel_js_vue_type_script_src_true_lang_default, [["render", render$3], ["__file", "D:/Desktop/t3/test/cs/source/JointSliderPanel/JointSliderPanel.vue"]]);
	// ../../test/cs/source/Teaching/Programs.js
	function programData({ name, note, points, playback, program_speed }) {
		return {
			name: name.trim(),
			note: note || "",
			program_speed: Number(playback?.program_speed ?? program_speed ?? 5),
			points
		};
	}
	function usePrograms(bench) {
		const programs = /* @__PURE__ */ ref([]);
		const programList = /* @__PURE__ */ ref(null);
		const activeProgram = /* @__PURE__ */ ref(-1);
		const selectedPoint = /* @__PURE__ */ ref(0);
		const loading = /* @__PURE__ */ ref(false);
		const busy = computed(() => loading.value || bench.state.busy);
		const currentProgram = computed(() => programs.value[activeProgram.value]);
		const points = computed(() => currentProgram.value?.points || []);
		const playback = computed(() => currentProgram.value?.playback);
		const currentPoint = computed(() => points.value[selectedPoint.value]);
		const locked = computed(() => {
			const status = bench.state.status;
			return currentProgram.value?.id != null && (status.active_task_id || status.active || status.queue);
		});
		const canDelete = computed(() => Boolean(currentProgram.value && !busy.value && !locked.value));
		const deleteHint = computed(() => {
			if (!currentProgram.value) return "暂无可删除的程序";
			if (locked.value) return "请先结束当前任务，再删除已保存的程序";
			return `删除当前程序：${currentProgram.value.name}`;
		});
		let nextKey = 0;
		function makeRow(value) {
			const storedPlayback = value.playback || {};
			const rowPlayback = {
				loops: 1,
				speed_scale: 1,
				start_index: 0,
				program_speed: value.program_speed ?? 5,
				...storedPlayback
			};
			return {
				...value,
				key: ++nextKey,
				playback: rowPlayback,
				dirty: value.id == null
			};
		}
		function focus(index) {
			activeProgram.value = index;
			selectedPoint.value = 0;
			nextTick(() => {
				programList.value?.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest" });
			});
		}
		async function load(index) {
			const row = programs.value[index];
			if (!row) return focus(-1);
			if (row.id != null && !row.dirty) {
				const saved = await request(`/programs/${row.id}`);
				Object.assign(row, saved, { dirty: false });
				row.playback.program_speed = saved.program_speed ?? row.playback.program_speed ?? 5;
				row.playback.start_index = Math.min(row.playback.start_index, Math.max(0, row.points.length - 1));
			}
			focus(index);
		}
		onMounted(async () => {
			loading.value = true;
			try {
				programs.value = (await request("/programs")).map(makeRow);
				await load(0);
			} catch (error) {
				bench.log(`读取示教程序失败：${error.message}`, "error");
			} finally {
				loading.value = false;
			}
		});
		function createProgram() {
			if (busy.value) return;
			let number = 1;
			while (programs.value.some((item) => item.name === `示教${number}`)) number++;
			programs.value.push(makeRow({
				name: `示教${number}`,
				note: "",
				points: [newPoint()]
			}));
			focus(programs.value.length - 1);
		}
		async function selectProgram(index) {
			if (busy.value || index === activeProgram.value) return;
			loading.value = true;
			try {
				await load(index);
			} catch (error) {
				bench.log(`读取示教程序失败：${error.message}`, "error");
			} finally {
				loading.value = false;
			}
		}
		async function removeProgram() {
			const row = currentProgram.value;
			if (!canDelete.value) return;
			if (!await bench.confirm("删除示教程序", `确认删除“${row.name}”及其 ${row.points.length} 个点位？`, "删除", "我确认删除该示教程序")) return;
			if (!canDelete.value || row !== currentProgram.value) return;
			await bench.perform(async () => {
				if (row.id != null) await request(`/programs/${row.id}`, "DELETE");
				const index = activeProgram.value;
				programs.value.splice(index, 1);
				focus(-1);
				await load(Math.min(index, programs.value.length - 1));
			});
		}
		async function saveData() {
			const row = currentProgram.value;
			const body = programData(row);
			if (!body.name) throw new Error("请输入程序名称");
			const saved = row.id == null ? await request("/programs", "POST", body) : await request(`/programs/${row.id}`, "PUT", {
				...body,
				expected_revision: row.revision
			});
			Object.assign(row, saved, { dirty: false });
			row.playback.program_speed = saved.program_speed ?? body.program_speed;
			return saved;
		}
		function saveProgram() {
			if (busy.value || !currentProgram.value) return;
			return bench.perform(saveData);
		}
		function markEdited() {
			if (currentProgram.value) currentProgram.value.dirty = true;
		}
		async function importProgram(event) {
			const file = event.target.files?.[0];
			event.target.value = "";
			if (!file || busy.value) return;
			await bench.perform(async () => {
				if (file.size > 2e6) throw new Error("程序文件不能超过 2 MB");
				const value = JSON.parse(await file.text());
				if (typeof value?.name !== "string" || !Array.isArray(value.points)) throw new Error("请选择工作台导出的 JSON 程序");
				const saved = await request("/programs", "POST", programData(value));
				programs.value.push(makeRow(saved));
				focus(programs.value.length - 1);
			});
		}
		function exportProgram() {
			if (!currentProgram.value || busy.value) return;
			const program = programData(currentProgram.value);
			const file = new Blob([JSON.stringify(program, null, 2)], { type: "application/json;charset=utf-8" });
			const link = document.createElement("a");
			link.href = URL.createObjectURL(file);
			link.download = `${program.name || "示教程序"}.json`;
			link.click();
			URL.revokeObjectURL(link.href);
		}
		return {
			programs,
			programList,
			activeProgram,
			selectedPoint,
			loading,
			busy,
			currentProgram,
			currentPoint,
			points,
			playback,
			canDelete,
			deleteHint,
			createProgram,
			selectProgram,
			removeProgram,
			saveData,
			saveProgram,
			markEdited,
			importProgram,
			exportProgram
		};
	}
	// ../../test/cs/source/Teaching/Capture.js
	function checkSample(sample, previous) {
		if (!(Array.isArray(sample?.joints_deg) && sample.joints_deg.length === 6 && sample.joints_deg.every((value, index) => Number.isFinite(value) && value >= jointLimits[index][0] && value <= jointLimits[index][1])) || sample.teach_mode !== "DRAG" || sample.hand_valid !== true || !Number.isFinite(sample.hand_percent) || sample.hand_percent < 0 || sample.hand_percent > 100) throw new Error("拖动示教反馈无效，请检查关节和手爪");
		if (!Number.isSafeInteger(sample.sample_seq) || !Number.isSafeInteger(sample.sample_ms) || sample.sample_seq < 0 || sample.sample_ms < 0 || previous && (sample.sample_seq <= previous.sample_seq || sample.sample_ms <= previous.sample_ms)) throw new Error("示教反馈未更新");
	}
	function moved(from, to, threshold) {
		return from.joints_deg.some((value, index) => Math.abs(value - to.joints_deg[index]) > threshold) || Math.abs(from.hand_percent - to.hand_percent) > threshold;
	}
	function useCapture(bench, library, mode, canOperate, insertPoint) {
		const hint = /* @__PURE__ */ ref("");
		watch(() => mode.value === "DRAG" && canOperate.value && !bench.dialog.value ? library.currentProgram.value : null, (program, _, onCleanup) => {
			hint.value = "自动采点已暂停";
			if (!program) return;
			let stopped = false;
			let timer;
			onCleanup(() => {
				stopped = true;
				clearTimeout(timer);
			});
			async function capture() {
				hint.value = "正在读取拖动示教起点";
				const { record_interval_ms: interval, still_threshold_deg: threshold } = await request("/settings");
				if (!Number.isInteger(interval) || interval < 50 || interval > 1e4 || !Number.isFinite(threshold) || threshold < .01 || threshold > 10) throw new Error("示教采样设置无效");
				let origin;
				let candidate;
				let previous;
				let stableCount = 0;
				while (!stopped) {
					if (program.points.length >= 1e3) throw new Error("程序点位已达 1000 个");
					const sample = await request("/teach/point");
					if (stopped) return;
					checkSample(sample, previous);
					previous = sample;
					origin ??= sample;
					if (!moved(origin, sample, threshold)) {
						candidate = null;
						hint.value = "拖动后停稳自动采点";
					} else if (!candidate || moved(candidate, sample, threshold)) {
						candidate = sample;
						stableCount = 1;
						hint.value = "等待停稳";
					} else if (++stableCount >= 3) {
						insertPoint({
							...newPoint(),
							kind: "manual",
							joints_deg: [...sample.joints_deg],
							hand_action: "percent",
							hand_percent: sample.hand_percent
						}, program.points.length);
						origin = sample;
						candidate = null;
						hint.value = "已记录当前点位";
					}
					await new Promise((resolve) => {
						timer = setTimeout(resolve, interval);
					});
				}
			}
			capture().catch((error) => {
				if (stopped) return;
				hint.value = "自动采点已停止，请查看终端";
				bench.log(`自动采点已停止：${error.message}`, "error");
			});
		}, {
			immediate: true,
			flush: "sync"
		});
		return hint;
	}
	// ../../test/cs/source/Teaching/Teaching.js?vue&type=script&src=true&lang.js
	var terminalTaskStates = /* @__PURE__ */ new Set([
		"succeeded",
		"failed",
		"stopped",
		"canceled",
		"interrupted"
	]);
	function handValue(point) {
		if (point.hand_action === "none") return "";
		if (point.hand_action === "open") return 100;
		if (point.hand_action === "close") return 0;
		return point.hand_percent;
	}
	function changeHand(point, value) {
		point.hand_action = value === "" ? "none" : "percent";
		point.hand_percent = value === "" ? 0 : Number(value);
	}
	async function changeMode(bench, mode) {
		const before = bench.state.status;
		const enabled = mode !== "OFF";
		const result = await request("/teach/mode", "POST", {
			enabled,
			mode,
			supported_by_operator: mode === "DRAG"
		});
		if (!result?.connected || result.teaching !== enabled || result.teach_mode !== mode || result.enabled !== (mode !== "DRAG")) throw new Error("未收到匹配的示教状态，请核对设备反馈");
		if (before.teach_mode === "DRAG" && mode !== "DRAG" && bench.state.status.teach_mode === "DRAG") await bench.refreshDeviceStatus();
		return result;
	}
	var Teaching_js_vue_type_script_src_true_lang_default = {
		name: "Teaching",
		props: { bench: {
			type: Object,
			required: true
		} },
		setup({ bench }) {
			const { state } = bench;
			const visible = /* @__PURE__ */ ref(true);
			const sheet = /* @__PURE__ */ ref(null);
			const teaching = computed(() => Boolean(state.status.connected && state.status.teaching));
			const mode = computed(() => teaching.value ? state.status.teach_mode : "OFF");
			const library = usePrograms(bench);
			const { busy, points, currentProgram, selectedPoint, playback, markEdited, saveData } = library;
			const playbackTaskId = /* @__PURE__ */ ref(null);
			const playbackTaskMode = /* @__PURE__ */ ref(null);
			const deviceIdle = computed(() => visible.value && !state.serviceOffline && state.status.connected && !state.status.active_task_id && !state.status.active && !state.status.queue && !activeFault(state.status) && !bench.controls.value.paused && !bench.controls.value.pending && (teaching.value || state.status.enabled));
			const canToggle = computed(() => deviceIdle.value && !busy.value && !bench.controlBusy.value);
			const canToggleTeaching = computed(() => canToggle.value && (teaching.value || Boolean(currentProgram.value)));
			const canSwitchMode = computed(() => teaching.value && canToggle.value && Boolean(currentProgram.value));
			const canRun = computed(() => canToggle.value && Boolean(currentProgram.value) && (teaching.value || movementAllowed(state.status)));
			const canEdit = computed(() => visible.value && bench.ready.value && !busy.value && !state.status.active && !state.status.active_task_id && !state.status.queue && mode.value !== "DRAG" && Boolean(currentProgram.value));
			const canAdd = computed(() => canEdit.value && points.value.length < 1e3);
			const toggleHint = computed(() => teaching.value ? "退出示教，保持当前位置并使能" : "请先连接、使能并回到 HOME，再进入编辑示教");
			const statusMessage = computed(() => {
				if (bench.controls.value.emergency) return "急停";
				const task = state.task;
				const activeTask = task?.id === state.status.active_task_id ? task : null;
				if (state.status.active_task_id && !terminalTaskStates.has(activeTask?.state)) return taskNames[activeTask?.state] || "执行中";
				if (!currentProgram.value) return "";
				return `${currentProgram.value.dirty ? "未保存" : "已保存"} ${points.value.length} 个点位`;
			});
			function resetPlaybackPosition() {
				selectedPoint.value = 0;
				if (playback.value) playback.value.start_index = 0;
			}
			function syncPlaybackPosition(task) {
				if (!playbackTaskId.value || task?.id !== playbackTaskId.value || terminalTaskStates.has(task?.state)) return;
				const pointIndex = task?.progress?.point_index;
				if (Number.isInteger(pointIndex) && pointIndex >= 0 && pointIndex < points.value.length) selectedPoint.value = pointIndex;
			}
			function handlePlaybackTask(task) {
				if (!playbackTaskId.value || task?.id !== playbackTaskId.value) return;
				if (task.state === "succeeded") {
					if (playbackTaskMode.value === "program") resetPlaybackPosition();
					playbackTaskId.value = null;
					playbackTaskMode.value = null;
					return;
				}
				if (terminalTaskStates.has(task.state)) {
					playbackTaskId.value = null;
					playbackTaskMode.value = null;
					return;
				}
				if (playbackTaskMode.value !== "program") return;
				syncPlaybackPosition(task);
			}
			let pendingConfirm = false;
			onActivated(() => {
				visible.value = true;
			});
			onDeactivated(() => {
				visible.value = false;
				if (pendingConfirm) bench.finishConfirm(false);
			});
			async function confirm(title, message, action, command = false) {
				const previous = mode.value;
				const program = currentProgram.value;
				const session = state.status.log_session_id;
				pendingConfirm = true;
				try {
					return (command ? await bench.confirmCommand(title, message, action) : await bench.confirm(title, message, action)) && canToggle.value && previous === mode.value && program === currentProgram.value && session === state.status.log_session_id;
				} finally {
					pendingConfirm = false;
				}
			}
			async function toggleTeaching() {
				if (!canToggle.value) return;
				if (teaching.value) {
					if (!await confirm("退出示教", "退出后机械臂将保持当前姿态并使能，请确认已扶稳。", "退出示教")) return;
					return bench.perform(() => changeMode(bench, "OFF"));
				}
				if (!currentProgram.value) return;
				if (!await confirm("进入示教", "请确认机械臂已回到 HOME。进入编辑示教后保持使能，可手动编辑点位。", "进入示教")) return;
				await bench.perform(async () => {
					const session = state.status.log_session_id;
					if (!(await request("/teach/prepare", "POST"))?.ready || !deviceIdle.value || teaching.value || session !== state.status.log_session_id) throw new Error("设备状态已变化，请重新进入示教");
					return changeMode(bench, "EDIT");
				}, "已进入编辑示教");
			}
			async function setMode(target) {
				if (!canSwitchMode.value || target === mode.value) return;
				if (target === "DRAG") {
					if (!await confirm("拖动示教", "请确认设备已到 HOME、手爪空载并扶稳机械臂。确认后六轴和手爪将失能，拖动停稳时自动采点。", "已扶稳，开始拖动")) return;
					return bench.perform(() => changeMode(bench, "DRAG"));
				}
				if (!await confirm("编辑示教", "请先扶稳机械臂，切换后按当前姿态重新使能。", "进入编辑")) return;
				return bench.perform(() => changeMode(bench, "EDIT"));
			}
			function insertPoint(point, index) {
				points.value.splice(index, 0, point);
				selectedPoint.value = index;
				markEdited();
				nextTick(() => {
					sheet.value?.querySelector(".is-selected")?.scrollIntoView({ block: "nearest" });
				});
			}
			const captureHint = useCapture(bench, library, mode, canSwitchMode, insertPoint);
			function addPoint() {
				if (canAdd.value) insertPoint(newPoint(), points.value.length);
			}
			function copyPoint(index) {
				if (!canAdd.value) return;
				const source = points.value[index];
				insertPoint({
					...source,
					joints_deg: [...source.joints_deg]
				}, index + 1);
			}
			async function removePoint(index) {
				if (!canEdit.value || points.value.length <= 1) return;
				const program = currentProgram.value;
				if (!await bench.confirm("删除示教点位", `确认删除第 ${index + 1} 个点位？`, "删除", "我确认删除该示教点位", false)) return;
				if (!visible.value || !canEdit.value || currentProgram.value !== program) return;
				points.value.splice(index, 1);
				selectedPoint.value = Math.min(index, points.value.length - 1);
				playback.value.start_index = Math.min(playback.value.start_index, points.value.length - 1);
				markEdited();
			}
			async function prepareMotion(save) {
				const before = state.status;
				const previous = mode.value;
				const saved = save ? await saveData() : null;
				if (!deviceIdle.value || mode.value !== previous || !sameDevice(before, state.status)) throw new Error("设备或示教状态已变化，已取消后续操作");
				const status = previous === "OFF" ? await request("/status") : await changeMode(bench, "OFF");
				if (!movementAllowed(status) || !sameDevice(before, status) || !sameDevice(before, state.status) || previous === "OFF" && !movementAllowed(state.status)) throw new Error("设备状态不可运动，已取消后续操作");
				return saved;
			}
			async function finishTeaching() {
				if (!canRun.value) return;
				if (!await confirm("结束并休息", (teaching.value ? "保存程序并退出示教" : "保存程序") + "后，将回到 REST、闭合手爪并失能。请确认运动区域已清空。", "结束并休息", true)) return;
				const result = await bench.perform(async () => {
					await prepareMotion(true);
					if (state.status.simulation && state.health.runtime !== "offline_preview") throw new Error("已保存程序，当前模拟后端不支持休息指令");
					return request("/device/command", "POST", {
						command: "!CLOSE",
						confirmed: true
					});
				});
				if (result !== null && result !== void 0) bench.markCommandConfirmed();
			}
			async function runProgram(point) {
				if (!canRun.value || !points.value.length) return;
				const options = { ...playback.value };
				if (!point && (!Number.isInteger(options.loops) || options.loops < 1 || options.loops > 999 || !Number.isFinite(options.speed_scale) || options.speed_scale < .1 || options.speed_scale > 3 || !Number.isFinite(options.program_speed) || options.program_speed < .1 || options.program_speed > 100)) {
					bench.log("循环次数请输入 1～999 的整数，倍率请输入 0.1～3，程序速度请输入 0.1～100", "error");
					return;
				}
				const action = teaching.value ? "将退出示教并使能后回放。" : "";
				if (!await confirm(point ? "单点回放" : "程序回放", action + "请确认已松手，机械臂和手爪运动区域已清空。", teaching.value ? "退出并回放" : "开始回放", true)) return;
				const result = await bench.perform(async () => {
					const saved = await prepareMotion(!point);
					if (!point && Number.isInteger(options.start_index)) selectedPoint.value = options.start_index;
					return point ? request("/motion", "POST", point) : request(`/programs/${saved.id}/run`, "POST", options);
				});
				if (result?.task_id) {
					playbackTaskId.value = result.task_id;
					playbackTaskMode.value = point ? "point" : "program";
					handlePlaybackTask(state.task);
				}
				if (result !== null && result !== void 0) bench.markCommandConfirmed();
			}
			watch(() => [
				state.task?.id,
				state.task?.state,
				state.task?.progress?.point_index
			], () => {
				handlePlaybackTask(state.task);
			});
			return {
				...library,
				sheet,
				teaching,
				mode,
				canToggle,
				canToggleTeaching,
				canSwitchMode,
				canRun,
				canEdit,
				canAdd,
				toggleHint,
				statusMessage,
				captureHint,
				jointLimits,
				handValue,
				changeHand,
				formatIndex: (index) => String(index + 1).padStart(2, "0"),
				toggleTeaching,
				setMode,
				addPoint,
				copyPoint,
				removePoint,
				finishTeaching,
				runProgram
			};
		}
	};
	// ../../test/cs/pages/Teaching/page.html?vue&type=template&src=true&lang.js
	var _hoisted_1$2 = {
		class: "teaching-page",
		"aria-label": "示教控制布局区域"
	};
	var _hoisted_2$2 = { class: "teaching-layout" };
	var _hoisted_3$2 = {
		class: "teaching-panel teaching-sidebar",
		"aria-label": "示教程序列表"
	};
	var _hoisted_4$2 = { class: "teaching-sidebar-header" };
	var _hoisted_5$2 = { class: "teaching-program-actions" };
	var _hoisted_6$2 = ["disabled"];
	var _hoisted_7$2 = ["disabled", "title"];
	var _hoisted_8$2 = {
		ref: "programList",
		class: "teaching-program-list"
	};
	var _hoisted_9$2 = [
		"aria-current",
		"disabled",
		"onClick"
	];
	var _hoisted_10$2 = { class: "teaching-program-number" };
	var _hoisted_11$2 = { class: "teaching-program-copy" };
	var _hoisted_12$2 = { class: "teaching-sidebar-footer" };
	var _hoisted_13$2 = ["disabled"];
	var _hoisted_14$2 = ["disabled"];
	var _hoisted_15$1 = ["disabled"];
	var _hoisted_16$1 = {
		class: "teaching-column",
		"aria-label": "示教编辑区域"
	};
	var _hoisted_17$1 = {
		class: "teaching-panel teaching-panel-first",
		"aria-label": "程序标题、示教操作与示教模式"
	};
	var _hoisted_18$1 = { class: "teaching-title-group" };
	var _hoisted_19$1 = { class: "teaching-program-name" };
	var _hoisted_20$1 = ["disabled"];
	var _hoisted_21$1 = {
		key: 1,
		name: "program-name",
		type: "text",
		value: "",
		"aria-label": "程序名称",
		disabled: ""
	};
	var _hoisted_22$1 = ["disabled", "title"];
	var _hoisted_23 = {
		class: "teaching-mode-group",
		"aria-label": "示教模式"
	};
	var _hoisted_24 = ["disabled", "aria-pressed"];
	var _hoisted_25 = ["disabled", "aria-pressed"];
	var _hoisted_26 = {
		class: "teaching-save-group",
		"aria-label": "程序保存操作"
	};
	var _hoisted_27 = ["disabled"];
	var _hoisted_28 = ["disabled"];
	var _hoisted_29 = ["disabled"];
	var _hoisted_30 = {
		key: 0,
		class: "teaching-panel teaching-panel-main",
		"aria-label": "示教点位编辑表"
	};
	var _hoisted_31 = { class: "teaching-point-table" };
	var _hoisted_32 = { class: "teaching-axis-title" };
	var _hoisted_33 = ["title"];
	var _hoisted_34 = ["onClick"];
	var _hoisted_35 = ["disabled"];
	var _hoisted_36 = [
		"onUpdate:modelValue",
		"name",
		"min",
		"max",
		"disabled",
		"aria-label"
	];
	var _hoisted_37 = [
		"value",
		"name",
		"disabled",
		"aria-label",
		"onInput"
	];
	var _hoisted_38 = ["name", "disabled"];
	var _hoisted_39 = { class: "teaching-point-actions" };
	var _hoisted_40 = [
		"aria-label",
		"disabled",
		"onClick"
	];
	var _hoisted_41 = [
		"aria-label",
		"disabled",
		"onClick"
	];
	var _hoisted_42 = [
		"aria-label",
		"disabled",
		"onClick"
	];
	var _hoisted_43 = {
		colspan: "10",
		class: "teaching-add-row"
	};
	var _hoisted_44 = ["disabled"];
	var _hoisted_45 = { key: 0 };
	var _hoisted_46 = { class: "teaching-point-properties" };
	var _hoisted_47 = ["disabled"];
	var _hoisted_48 = {
		key: 1,
		name: "point-speed",
		type: "number",
		disabled: ""
	};
	var _hoisted_49 = ["disabled"];
	var _hoisted_50 = {
		key: 1,
		name: "point-dwell",
		type: "number",
		disabled: ""
	};
	var _hoisted_51 = ["disabled"];
	var _hoisted_52 = {
		class: "teaching-playback-inline",
		"aria-label": "程序回放设置"
	};
	var _hoisted_53 = ["disabled"];
	var _hoisted_54 = ["disabled"];
	var _hoisted_55 = ["disabled"];
	var _hoisted_56 = ["value"];
	var _hoisted_57 = {
		class: "teaching-playback-state",
		role: "status"
	};
	var _hoisted_58 = {
		key: 1,
		class: "teaching-empty",
		role: "status"
	};
	var _hoisted_59 = { key: 0 };
	var _hoisted_60 = ["disabled"];
	function render$2(_ctx, _cache, $props, $setup, $data, $options) {
		return openBlock(), createElementBlock("section", _hoisted_1$2, [createBaseVNode("div", _hoisted_2$2, [createBaseVNode("aside", _hoisted_3$2, [
			createBaseVNode("header", _hoisted_4$2, [_cache[27] || (_cache[27] = createBaseVNode("strong", null, "示教程序", -1)), createBaseVNode("div", _hoisted_5$2, [createBaseVNode("button", {
				type: "button",
				class: "teaching-program-create",
				disabled: _ctx.busy,
				onClick: _cache[0] || (_cache[0] = (...args) => _ctx.createProgram && _ctx.createProgram(...args))
			}, " 新建 ", 8, _hoisted_6$2), createBaseVNode("button", {
				type: "button",
				class: "teaching-program-delete",
				disabled: !_ctx.canDelete,
				title: _ctx.deleteHint,
				onClick: _cache[1] || (_cache[1] = (...args) => _ctx.removeProgram && _ctx.removeProgram(...args))
			}, " 删除 ", 8, _hoisted_7$2)])]),
			createBaseVNode("div", _hoisted_8$2, [(openBlock(true), createElementBlock(Fragment, null, renderList(_ctx.programs, (program, index) => {
				return openBlock(), createElementBlock("button", {
					key: program.key,
					type: "button",
					class: "teaching-program-item",
					"aria-current": index === _ctx.activeProgram ? "true" : void 0,
					disabled: _ctx.busy,
					onClick: ($event) => _ctx.selectProgram(index)
				}, [
					createBaseVNode("span", _hoisted_10$2, toDisplayString(_ctx.formatIndex(index)), 1),
					createBaseVNode("span", _hoisted_11$2, [createBaseVNode("b", null, toDisplayString(program.name), 1), createBaseVNode("small", null, toDisplayString(program.points?.length ?? program.point_count) + " 个点位", 1)]),
					createBaseVNode("span", { class: normalizeClass(["teaching-program-state", { "is-dirty": program.dirty }]) }, toDisplayString(program.dirty ? "未保存" : "已保存"), 3)
				], 8, _hoisted_9$2);
			}), 128))], 512),
			createBaseVNode("footer", _hoisted_12$2, [
				createBaseVNode("input", {
					ref: "fileInput",
					name: "teaching-import",
					type: "file",
					hidden: "",
					accept: ".json,application/json",
					"aria-label": "导入示教程序",
					disabled: _ctx.busy,
					onChange: _cache[2] || (_cache[2] = (...args) => _ctx.importProgram && _ctx.importProgram(...args))
				}, null, 40, _hoisted_13$2),
				createBaseVNode("button", {
					type: "button",
					class: "teaching-mini-button",
					disabled: _ctx.busy,
					onClick: _cache[3] || (_cache[3] = ($event) => _ctx.$refs.fileInput.click())
				}, "导入", 8, _hoisted_14$2),
				createBaseVNode("button", {
					type: "button",
					class: "teaching-mini-button",
					disabled: !_ctx.canEdit,
					onClick: _cache[4] || (_cache[4] = (...args) => _ctx.exportProgram && _ctx.exportProgram(...args))
				}, "导出", 8, _hoisted_15$1)
			])
		]), createBaseVNode("div", _hoisted_16$1, [createBaseVNode("section", _hoisted_17$1, [
			createBaseVNode("div", _hoisted_18$1, [_cache[29] || (_cache[29] = createBaseVNode("span", {
				class: "teaching-title-icon",
				"aria-hidden": "true"
			}, "◆", -1)), createBaseVNode("label", _hoisted_19$1, [_cache[28] || (_cache[28] = createBaseVNode("span", null, "程序", -1)), _ctx.currentProgram ? withDirectives((openBlock(), createElementBlock("input", {
				key: 0,
				"onUpdate:modelValue": _cache[5] || (_cache[5] = ($event) => _ctx.currentProgram.name = $event),
				name: "program-name",
				type: "text",
				maxlength: "100",
				"aria-label": "程序名称",
				disabled: !_ctx.canEdit,
				onInput: _cache[6] || (_cache[6] = (...args) => _ctx.markEdited && _ctx.markEdited(...args))
			}, null, 40, _hoisted_20$1)), [[vModelText, _ctx.currentProgram.name]]) : (openBlock(), createElementBlock("input", _hoisted_21$1))])]),
			createBaseVNode("button", {
				type: "button",
				class: "teaching-action teaching-action--warning",
				disabled: !_ctx.canToggleTeaching,
				title: _ctx.toggleHint,
				onClick: _cache[7] || (_cache[7] = (...args) => _ctx.toggleTeaching && _ctx.toggleTeaching(...args))
			}, [createBaseVNode("b", null, toDisplayString(_ctx.teaching ? "TEACH OFF" : "TEACH ON"), 1), createBaseVNode("span", null, toDisplayString(_ctx.teaching ? "退出示教" : "进入示教"), 1)], 8, _hoisted_22$1),
			createBaseVNode("div", _hoisted_23, [createBaseVNode("button", {
				type: "button",
				disabled: !_ctx.canSwitchMode,
				"aria-pressed": _ctx.mode === "EDIT",
				onClick: _cache[8] || (_cache[8] = ($event) => _ctx.setMode("EDIT"))
			}, [..._cache[30] || (_cache[30] = [createBaseVNode("b", null, "EDIT", -1), createBaseVNode("span", null, "编辑示教", -1)])], 8, _hoisted_24), createBaseVNode("button", {
				type: "button",
				disabled: !_ctx.canSwitchMode,
				"aria-pressed": _ctx.mode === "DRAG",
				onClick: _cache[9] || (_cache[9] = ($event) => _ctx.setMode("DRAG"))
			}, [..._cache[31] || (_cache[31] = [createBaseVNode("b", null, "DRAG", -1), createBaseVNode("span", null, "拖动示教", -1)])], 8, _hoisted_25)]),
			createBaseVNode("div", _hoisted_26, [createBaseVNode("button", {
				type: "button",
				class: "teaching-action",
				disabled: !_ctx.canEdit,
				onClick: _cache[10] || (_cache[10] = (...args) => _ctx.saveProgram && _ctx.saveProgram(...args))
			}, [..._cache[32] || (_cache[32] = [createBaseVNode("b", null, "SAVE", -1), createBaseVNode("span", null, "保存程序", -1)])], 8, _hoisted_27), createBaseVNode("button", {
				type: "button",
				class: "teaching-action teaching-action--danger",
				disabled: !_ctx.canRun,
				onClick: _cache[11] || (_cache[11] = (...args) => _ctx.finishTeaching && _ctx.finishTeaching(...args))
			}, [..._cache[33] || (_cache[33] = [createBaseVNode("b", null, "FINISH", -1), createBaseVNode("span", null, "结束并休息", -1)])], 8, _hoisted_28)]),
			createBaseVNode("button", {
				type: "button",
				class: "teaching-playback-button",
				disabled: !_ctx.canRun || !_ctx.points.length,
				onClick: _cache[12] || (_cache[12] = ($event) => _ctx.runProgram())
			}, [..._cache[34] || (_cache[34] = [createBaseVNode("b", null, "PLAY", -1), createBaseVNode("span", null, "回放程序", -1)])], 8, _hoisted_29)
		]), _ctx.currentProgram ? (openBlock(), createElementBlock("section", _hoisted_30, [createBaseVNode("div", {
			ref: "sheet",
			class: "teaching-table-wrap",
			onInput: _cache[16] || (_cache[16] = (...args) => _ctx.markEdited && _ctx.markEdited(...args))
		}, [createBaseVNode("table", _hoisted_31, [createBaseVNode("thead", null, [createBaseVNode("tr", null, [
			_cache[36] || (_cache[36] = createBaseVNode("th", null, "点位", -1)),
			(openBlock(), createElementBlock(Fragment, null, renderList(6, (axis) => {
				return createBaseVNode("th", {
					key: axis,
					class: "teaching-axis-header"
				}, [createBaseVNode("div", _hoisted_32, [createBaseVNode("span", null, "J" + toDisplayString(axis), 1), _cache[35] || (_cache[35] = createBaseVNode("small", null, "°", -1))]), createBaseVNode("div", {
					class: "teaching-axis-limits",
					title: `${_ctx.jointLimits[axis - 1][0]}~${_ctx.jointLimits[axis - 1][1]}°`
				}, [createBaseVNode("span", null, toDisplayString(_ctx.jointLimits[axis - 1][0]) + "~" + toDisplayString(_ctx.jointLimits[axis - 1][1]), 1)], 8, _hoisted_33)]);
			}), 64)),
			_cache[37] || (_cache[37] = createBaseVNode("th", { class: "teaching-axis-header" }, [createBaseVNode("div", { class: "teaching-axis-title" }, [createBaseVNode("span", null, "手爪"), createBaseVNode("small", null, "%")]), createBaseVNode("div", {
				class: "teaching-axis-limits",
				title: "0~100%"
			}, [createBaseVNode("span", null, "0~100")])], -1)),
			_cache[38] || (_cache[38] = createBaseVNode("th", null, [createTextVNode("程序速度"), createBaseVNode("small", null, "%")], -1)),
			_cache[39] || (_cache[39] = createBaseVNode("th", null, "操作", -1))
		])]), createBaseVNode("tbody", null, [(openBlock(true), createElementBlock(Fragment, null, renderList(_ctx.points, (point, index) => {
			return openBlock(), createElementBlock("tr", {
				key: index,
				class: normalizeClass({ "is-selected": _ctx.selectedPoint === index }),
				onClick: ($event) => _ctx.canEdit && (_ctx.selectedPoint = index)
			}, [
				createBaseVNode("td", null, [createBaseVNode("button", {
					type: "button",
					class: "teaching-point-index",
					disabled: !_ctx.canEdit
				}, toDisplayString(_ctx.formatIndex(index)), 9, _hoisted_35)]),
				(openBlock(), createElementBlock(Fragment, null, renderList(6, (axis) => {
					return createBaseVNode("td", { key: axis }, [withDirectives(createBaseVNode("input", {
						"onUpdate:modelValue": ($event) => point.joints_deg[axis - 1] = $event,
						name: `point-${index + 1}-j${axis}`,
						type: "number",
						step: "0.1",
						min: _ctx.jointLimits[axis - 1][0],
						max: _ctx.jointLimits[axis - 1][1],
						disabled: !_ctx.canEdit,
						"aria-label": `第${index + 1}点 J${axis}`
					}, null, 8, _hoisted_36), [[
						vModelText,
						point.joints_deg[axis - 1],
						void 0,
						{ number: true }
					]])]);
				}), 64)),
				createBaseVNode("td", null, [createBaseVNode("input", {
					value: _ctx.handValue(point),
					name: `point-${index + 1}-hand`,
					type: "number",
					min: "0",
					max: "100",
					step: "0.1",
					disabled: !_ctx.canEdit,
					placeholder: "—",
					title: "留空不动作，0 为闭合",
					"aria-label": `第${index + 1}点手爪开度`,
					onInput: ($event) => _ctx.changeHand(point, $event.target.value)
				}, null, 40, _hoisted_37)]),
				createBaseVNode("td", null, [withDirectives(createBaseVNode("input", {
					"onUpdate:modelValue": _cache[13] || (_cache[13] = ($event) => _ctx.playback.program_speed = $event),
					name: `point-${index + 1}-program-speed`,
					type: "number",
					min: "0.1",
					max: "100",
					step: "0.1",
					disabled: !_ctx.canEdit,
					"aria-label": "程序回放速度",
					onInput: _cache[14] || (_cache[14] = (...args) => _ctx.markEdited && _ctx.markEdited(...args))
				}, null, 40, _hoisted_38), [[
					vModelText,
					_ctx.playback.program_speed,
					void 0,
					{ number: true }
				]])]),
				createBaseVNode("td", _hoisted_39, [
					createBaseVNode("button", {
						type: "button",
						title: "执行点位",
						"aria-label": `执行第${index + 1}点`,
						disabled: !_ctx.canRun,
						onClick: withModifiers(($event) => _ctx.runProgram(point), ["stop"])
					}, "▶", 8, _hoisted_40),
					createBaseVNode("button", {
						type: "button",
						class: "teaching-copy-point",
						title: "复制点位",
						"aria-label": `复制第${index + 1}点`,
						disabled: !_ctx.canAdd,
						onClick: withModifiers(($event) => _ctx.copyPoint(index), ["stop"])
					}, "⧉", 8, _hoisted_41),
					createBaseVNode("button", {
						type: "button",
						title: "删除点位",
						"aria-label": `删除第${index + 1}点`,
						disabled: !_ctx.canEdit || _ctx.points.length <= 1,
						onClick: withModifiers(($event) => _ctx.removePoint(index), ["stop"])
					}, "×", 8, _hoisted_42)
				])
			], 10, _hoisted_34);
		}), 128)), createBaseVNode("tr", null, [createBaseVNode("td", _hoisted_43, [createBaseVNode("button", {
			type: "button",
			disabled: !_ctx.canAdd,
			onClick: _cache[15] || (_cache[15] = (...args) => _ctx.addPoint && _ctx.addPoint(...args))
		}, "＋ 新增点位", 8, _hoisted_44), _ctx.mode === "DRAG" ? (openBlock(), createElementBlock("span", _hoisted_45, toDisplayString(_ctx.captureHint), 1)) : createCommentVNode("v-if", true)])])])])], 544), createBaseVNode("div", _hoisted_46, [
			createBaseVNode("span", null, "当前点位 " + toDisplayString(_ctx.currentPoint ? _ctx.formatIndex(_ctx.selectedPoint) : "—"), 1),
			createBaseVNode("label", null, [_cache[40] || (_cache[40] = createTextVNode(" 单点速度 ", -1)), _ctx.currentPoint ? withDirectives((openBlock(), createElementBlock("input", {
				key: 0,
				"onUpdate:modelValue": _cache[17] || (_cache[17] = ($event) => _ctx.currentPoint.speed = $event),
				name: "point-speed",
				type: "number",
				min: "0.1",
				max: "100",
				step: "0.1",
				disabled: !_ctx.canEdit,
				onInput: _cache[18] || (_cache[18] = (...args) => _ctx.markEdited && _ctx.markEdited(...args))
			}, null, 40, _hoisted_47)), [[
				vModelText,
				_ctx.currentPoint.speed,
				void 0,
				{ number: true }
			]]) : (openBlock(), createElementBlock("input", _hoisted_48))]),
			createBaseVNode("label", null, [_cache[41] || (_cache[41] = createTextVNode(" 停留 ", -1)), _ctx.currentPoint ? withDirectives((openBlock(), createElementBlock("input", {
				key: 0,
				"onUpdate:modelValue": _cache[19] || (_cache[19] = ($event) => _ctx.currentPoint.dwell_ms = $event),
				name: "point-dwell",
				type: "number",
				min: "0",
				max: "3600000",
				step: "1",
				disabled: !_ctx.canEdit,
				onInput: _cache[20] || (_cache[20] = (...args) => _ctx.markEdited && _ctx.markEdited(...args))
			}, null, 40, _hoisted_49)), [[
				vModelText,
				_ctx.currentPoint.dwell_ms,
				void 0,
				{ number: true }
			]]) : (openBlock(), createElementBlock("input", _hoisted_50))]),
			createBaseVNode("label", null, [_cache[42] || (_cache[42] = createTextVNode("备注", -1)), withDirectives(createBaseVNode("input", {
				"onUpdate:modelValue": _cache[21] || (_cache[21] = ($event) => _ctx.currentProgram.note = $event),
				name: "program-note",
				type: "text",
				maxlength: "2000",
				placeholder: "程序备注",
				disabled: !_ctx.canEdit,
				onInput: _cache[22] || (_cache[22] = (...args) => _ctx.markEdited && _ctx.markEdited(...args))
			}, null, 40, _hoisted_51), [[vModelText, _ctx.currentProgram.note]])]),
			createBaseVNode("div", _hoisted_52, [
				createBaseVNode("label", null, [_cache[43] || (_cache[43] = createTextVNode("循环", -1)), withDirectives(createBaseVNode("input", {
					"onUpdate:modelValue": _cache[23] || (_cache[23] = ($event) => _ctx.playback.loops = $event),
					name: "playback-loops",
					type: "number",
					min: "1",
					max: "999",
					disabled: !_ctx.canEdit
				}, null, 8, _hoisted_53), [[
					vModelText,
					_ctx.playback.loops,
					void 0,
					{ number: true }
				]])]),
				createBaseVNode("label", null, [_cache[44] || (_cache[44] = createTextVNode("倍率", -1)), withDirectives(createBaseVNode("input", {
					"onUpdate:modelValue": _cache[24] || (_cache[24] = ($event) => _ctx.playback.speed_scale = $event),
					name: "playback-speed",
					type: "number",
					min: "0.1",
					max: "3",
					step: "0.1",
					disabled: !_ctx.canEdit
				}, null, 8, _hoisted_54), [[
					vModelText,
					_ctx.playback.speed_scale,
					void 0,
					{ number: true }
				]])]),
				createBaseVNode("label", null, [_cache[45] || (_cache[45] = createTextVNode("起点 ", -1)), withDirectives(createBaseVNode("select", {
					"onUpdate:modelValue": _cache[25] || (_cache[25] = ($event) => _ctx.playback.start_index = $event),
					name: "playback-start",
					disabled: !_ctx.canEdit || !_ctx.points.length
				}, [(openBlock(true), createElementBlock(Fragment, null, renderList(_ctx.points, (_, index) => {
					return openBlock(), createElementBlock("option", {
						key: index,
						value: index
					}, toDisplayString(_ctx.formatIndex(index)), 9, _hoisted_56);
				}), 128))], 8, _hoisted_55), [[
					vModelSelect,
					_ctx.playback.start_index,
					void 0,
					{ number: true }
				]])]),
				createBaseVNode("span", _hoisted_57, toDisplayString(_ctx.statusMessage), 1)
			])
		])])) : (openBlock(), createElementBlock("div", _hoisted_58, [
			createBaseVNode("strong", null, toDisplayString(_ctx.loading ? "正在读取程序" : "暂无示教程序"), 1),
			!_ctx.loading ? (openBlock(), createElementBlock("span", _hoisted_59, "点击左侧「新建」或「导入」开始编辑")) : createCommentVNode("v-if", true),
			_ctx.teaching ? (openBlock(), createElementBlock("button", {
				key: 1,
				type: "button",
				class: "teaching-action",
				disabled: !_ctx.canToggle,
				onClick: _cache[26] || (_cache[26] = (...args) => _ctx.toggleTeaching && _ctx.toggleTeaching(...args))
			}, "退出示教", 8, _hoisted_60)) : createCommentVNode("v-if", true)
		]))])])]);
	}
	// ../../test/cs/source/Teaching/Teaching.vue
	var Teaching_default = /*#__PURE__*/ _plugin_vue_export_helper_default(Teaching_js_vue_type_script_src_true_lang_default, [["render", render$2], ["__file", "D:/Desktop/t3/test/cs/source/Teaching/Teaching.vue"]]);
	// ../../test/cs/source/TerminalPanel/TerminalPanel.js?vue&type=script&src=true&lang.js
	var TerminalPanel_js_vue_type_script_src_true_lang_default = /* @__PURE__ */ defineComponent({
		name: "TerminalPanel",
		props: { bench: {
			type: Object,
			required: true
		} },
		setup({ bench }) {
			const command = /* @__PURE__ */ ref("");
			const filter = /* @__PURE__ */ ref("all");
			const history = createCommandHistory();
			const suggestions = /* @__PURE__ */ ref([]);
			const commandInput = /* @__PURE__ */ ref(null);
			const output = /* @__PURE__ */ ref(null);
			const following = /* @__PURE__ */ ref(true);
			const state = bench.state;
			const canSend = computed(() => {
				const value = command.value.trim();
				if (!state.status.connected || !value) return false;
				const action = controlAction(value);
				if (action === "stop") return true;
				return !bench.controlBusy.value && (Boolean(action) || !state.busy);
			});
			const entries = computed(() => terminalEntries(state.logs));
			const displayLogs = computed(() => entries.value.filter((row) => filter.value === "all" || (filter.value === "error" ? row.level === "error" : row.direction === filter.value)));
			function submitCommand() {
				if (!canSend.value) return;
				const value = command.value.trim();
				history.push(value);
				command.value = "";
				suggestions.value = [];
				commandInput.value?.focus();
				bench.command(value);
			}
			function moveHistory(step) {
				command.value = history.recall(step, command.value);
				suggestions.value = [];
			}
			function complete(event) {
				const result = completeCommand(command.value, state.commands);
				if (!result.matches.length || event.shiftKey) return;
				event.preventDefault();
				command.value = result.value;
				suggestions.value = result.matches.length > 1 ? result.matches : [];
			}
			function choose(item) {
				command.value = item.example || item.name;
				suggestions.value = [];
				commandInput.value?.focus();
			}
			function follow() {
				following.value = true;
				output.value?.scrollTo({ top: 0 });
			}
			watch(filter, follow, { flush: "post" });
			watch(() => displayLogs.value[0]?.id, () => {
				if (following.value) follow();
			}, { flush: "post" });
			return {
				state,
				filter,
				command,
				commandInput,
				output,
				following,
				suggestions,
				canSend,
				displayLogs,
				submitCommand,
				moveHistory,
				complete,
				choose,
				follow
			};
		}
	});
	// ../../test/cs/pages/TerminalPanel/page.html?vue&type=template&src=true&lang.js
	var _hoisted_1$1 = {
		class: "terminal-panel",
		"aria-label": "设备终端"
	};
	var _hoisted_2$1 = { class: "terminal-panel-header" };
	var _hoisted_3$1 = { class: "terminal-panel-title" };
	var _hoisted_4$1 = ["disabled"];
	var _hoisted_5$1 = ["disabled"];
	var _hoisted_6$1 = ["disabled"];
	var _hoisted_7$1 = {
		key: 0,
		class: "terminal-suggestions",
		"aria-label": "命令补全候选"
	};
	var _hoisted_8$1 = ["title", "onClick"];
	var _hoisted_9$1 = {
		key: 0,
		class: "terminal-panel-empty"
	};
	var _hoisted_10$1 = [
		"data-level",
		"title",
		"data-transaction"
	];
	var _hoisted_11$1 = { class: "terminal-entry-time" };
	var _hoisted_12$1 = { class: "terminal-entry-prefix" };
	var _hoisted_13$1 = { class: "terminal-entry-lines" };
	var _hoisted_14$1 = ["data-level", "data-tone"];
	function render$1(_ctx, _cache, $props, $setup, $data, $options) {
		return openBlock(), createElementBlock("section", _hoisted_1$1, [
			createBaseVNode("header", _hoisted_2$1, [
				createBaseVNode("div", _hoisted_3$1, [_cache[13] || (_cache[13] = createBaseVNode("span", {
					class: "terminal-panel-dot",
					"aria-hidden": "true"
				}, null, -1)), createBaseVNode("span", null, toDisplayString(_ctx.state.status.simulation ? "模拟终端" : "设备终端"), 1)]),
				withDirectives(createBaseVNode("select", {
					"onUpdate:modelValue": _cache[0] || (_cache[0] = ($event) => _ctx.filter = $event),
					name: "log-filter",
					"aria-label": "日志筛选"
				}, [..._cache[14] || (_cache[14] = [
					createBaseVNode("option", { value: "all" }, "全部", -1),
					createBaseVNode("option", { value: "tx" }, "发送", -1),
					createBaseVNode("option", { value: "rx" }, "接收", -1),
					createBaseVNode("option", { value: "error" }, "异常", -1)
				])], 512), [[vModelSelect, _ctx.filter]]),
				!_ctx.following ? (openBlock(), createElementBlock("button", {
					key: 0,
					type: "button",
					onClick: _cache[1] || (_cache[1] = (...args) => _ctx.follow && _ctx.follow(...args))
				}, "回到最新")) : createCommentVNode("v-if", true),
				_ctx.state.faultSnapshot ? (openBlock(), createElementBlock("button", {
					key: 1,
					type: "button",
					onClick: _cache[2] || (_cache[2] = (...args) => _ctx.bench.exportFault && _ctx.bench.exportFault(...args))
				}, "导出故障")) : createCommentVNode("v-if", true)
			]),
			createBaseVNode("form", {
				class: "terminal-panel-input",
				onSubmit: _cache[11] || (_cache[11] = withModifiers((...args) => _ctx.submitCommand && _ctx.submitCommand(...args), ["prevent"]))
			}, [
				_cache[18] || (_cache[18] = createBaseVNode("span", {
					class: "terminal-panel-prompt",
					"aria-hidden": "true"
				}, ">>>", -1)),
				withDirectives(createBaseVNode("input", {
					id: "terminal-command",
					ref: "commandInput",
					"onUpdate:modelValue": _cache[3] || (_cache[3] = ($event) => _ctx.command = $event),
					name: "terminal-command",
					type: "text",
					autocomplete: "off",
					spellcheck: "false",
					placeholder: "输入命令，如 #STATUS；↑ ↓ 历史，Tab 补全",
					"aria-label": "终端命令",
					onInput: _cache[4] || (_cache[4] = ($event) => _ctx.suggestions = []),
					onKeydown: [
						_cache[5] || (_cache[5] = withKeys(withModifiers(($event) => _ctx.moveHistory(-1), ["prevent"]), ["up"])),
						_cache[6] || (_cache[6] = withKeys(withModifiers(($event) => _ctx.moveHistory(1), ["prevent"]), ["down"])),
						_cache[7] || (_cache[7] = withKeys((...args) => _ctx.complete && _ctx.complete(...args), ["tab"])),
						_cache[8] || (_cache[8] = withKeys(($event) => _ctx.suggestions = [], ["esc"]))
					]
				}, null, 544), [[vModelText, _ctx.command]]),
				createBaseVNode("button", {
					type: "submit",
					disabled: !_ctx.canSend
				}, [..._cache[15] || (_cache[15] = [createBaseVNode("span", null, "Send", -1), createBaseVNode("span", null, "发送", -1)])], 8, _hoisted_4$1),
				createBaseVNode("button", {
					type: "button",
					disabled: !_ctx.state.logs.length,
					onClick: _cache[9] || (_cache[9] = (...args) => _ctx.bench.exportLogs && _ctx.bench.exportLogs(...args))
				}, [..._cache[16] || (_cache[16] = [createBaseVNode("span", null, "Export", -1), createBaseVNode("span", null, "导出日志", -1)])], 8, _hoisted_5$1),
				createBaseVNode("button", {
					type: "button",
					disabled: !_ctx.state.logs.length,
					onClick: _cache[10] || (_cache[10] = (...args) => _ctx.bench.clearLogs && _ctx.bench.clearLogs(...args))
				}, [..._cache[17] || (_cache[17] = [createBaseVNode("span", null, "Clear", -1), createBaseVNode("span", null, "清空终端", -1)])], 8, _hoisted_6$1),
				_ctx.suggestions.length ? (openBlock(), createElementBlock("div", _hoisted_7$1, [(openBlock(true), createElementBlock(Fragment, null, renderList(_ctx.suggestions, (item) => {
					return openBlock(), createElementBlock("button", {
						key: item.name,
						type: "button",
						title: item.description,
						onClick: ($event) => _ctx.choose(item)
					}, toDisplayString(item.name), 9, _hoisted_8$1);
				}), 128))])) : createCommentVNode("v-if", true)
			], 32),
			createBaseVNode("div", {
				ref: "output",
				class: "terminal-panel-output",
				role: "log",
				"aria-live": "off",
				onScroll: _cache[12] || (_cache[12] = ($event) => _ctx.following = $event.target.scrollTop < 10)
			}, [!_ctx.displayLogs.length ? (openBlock(), createElementBlock("p", _hoisted_9$1, [_cache[19] || (_cache[19] = createBaseVNode("span", { class: "terminal-panel-empty-prompt" }, "~", -1)), createTextVNode(" " + toDisplayString(_ctx.filter === "all" ? "等待设备信息…" : "暂无匹配信息"), 1)])) : createCommentVNode("v-if", true), (openBlock(true), createElementBlock(Fragment, null, renderList(_ctx.displayLogs, (row) => {
				return openBlock(), createElementBlock("div", {
					key: row.id,
					class: "terminal-entry",
					"data-level": row.level,
					title: row.text,
					"data-transaction": row.transactionId
				}, [
					createBaseVNode("time", _hoisted_11$1, "[" + toDisplayString(row.at) + "]", 1),
					createBaseVNode("span", _hoisted_12$1, toDisplayString(row.marker), 1),
					createBaseVNode("div", _hoisted_13$1, [(openBlock(true), createElementBlock(Fragment, null, renderList(row.lines, (line) => {
						return openBlock(), createElementBlock("div", {
							key: line.id,
							class: "terminal-entry-message",
							"data-level": line.level,
							"data-tone": line.error ? "error" : line.direction
						}, toDisplayString(line.displayText), 9, _hoisted_14$1);
					}), 128))])
				], 8, _hoisted_10$1);
			}), 128))], 544)
		]);
	}
	// ../../test/cs/source/Workbench.js?vue&type=script&src=true&lang.js
	var Workbench_js_vue_type_script_src_true_lang_default = /* @__PURE__ */ defineComponent({
		components: {
			ConnectionToolbar: ConnectionToolbar_default,
			MotionCommandLayout: MotionCommandLayout_default,
			JointSliderPanel: JointSliderPanel_default,
			Teaching: Teaching_default,
			TerminalPanel: /* @__PURE__ */ _plugin_vue_export_helper_default(TerminalPanel_js_vue_type_script_src_true_lang_default, [["render", render$1], ["__file", "D:/Desktop/t3/test/cs/source/TerminalPanel/TerminalPanel.vue"]])
		},
		props: {
			edition: {
				type: String,
				required: true
			},
			version: {
				type: String,
				required: true
			},
			backendName: {
				type: String,
				default: ""
			}
		},
		setup(props) {
			const bench = useWorkbench(props.edition, props.backendName);
			const state = bench.state;
			const activePage = /* @__PURE__ */ ref("motion");
			const pages = {
				motion: "运动控制",
				teaching: "示教控制"
			};
			const nodes = computed(() => nodeStates(state.status));
			const fault = computed(() => activeFault(state.status));
			const nodeLabel = computed(() => {
				if (state.serviceOffline) return "服务离线";
				if (fault.value) return "异常";
				if (state.status.simulation) return "模拟";
				const online = nodes.value.filter((node) => node.state === "online").length;
				return online ? online + "/7 在线" : "未采集";
			});
			function stop() {
				bench.finishConfirm(false);
				bench.control("stop");
			}
			const desktop = /* @__PURE__ */ ref(false);
			function detectWindow() {
				desktop.value = Boolean(window.t3Window || window.pywebview?.api?.close);
			}
			function windowAction(action) {
				if (window.t3Window) window.t3Window(action);
				else window.pywebview?.api?.[action]?.();
			}
			onMounted(() => {
				detectWindow();
				window.addEventListener("pywebviewready", detectWindow);
			});
			onUnmounted(() => window.removeEventListener("pywebviewready", detectWindow));
			return {
				bench,
				state,
				activePage,
				pages,
				nodes,
				fault,
				nodeLabel,
				stop,
				desktop,
				windowAction
			};
		}
	});
	// ../../test/cs/pages/Workbench/page.html?vue&type=template&src=true&lang.js
	var _hoisted_1 = ["data-edition"];
	var _hoisted_2 = ["inert"];
	var _hoisted_3 = {
		class: "test-block test-block-one",
		"aria-label": "品牌、导航与节点状态"
	};
	var _hoisted_4 = { class: "test-brand" };
	var _hoisted_5 = ["title"];
	var _hoisted_6 = {
		class: "test-navigation",
		"aria-label": "工作模块"
	};
	var _hoisted_7 = ["aria-current", "onClick"];
	var _hoisted_8 = ["title"];
	var _hoisted_9 = { class: "test-node-list" };
	var _hoisted_10 = [
		"title",
		"data-status",
		"aria-label"
	];
	var _hoisted_11 = {
		class: "test-window-actions",
		role: "group",
		"aria-label": "窗口操作"
	};
	var _hoisted_12 = ["disabled", "title"];
	var _hoisted_13 = ["disabled", "title"];
	var _hoisted_14 = {
		class: "test-block test-block-two",
		"aria-label": "第二块，750像素宽，50像素高"
	};
	var _hoisted_15 = {
		class: "test-block test-block-three",
		"aria-label": "运动控制"
	};
	var _hoisted_16 = {
		class: "test-block test-block-four",
		"aria-label": "第四块，750像素宽，190像素高，关节滑动控制"
	};
	var _hoisted_17 = {
		class: "test-block test-block-five",
		"aria-label": "设备终端"
	};
	var _hoisted_18 = {
		class: "confirm-dialog",
		role: "dialog",
		"aria-modal": "true",
		"aria-labelledby": "confirmation-title"
	};
	var _hoisted_19 = { id: "confirmation-title" };
	var _hoisted_20 = { key: 0 };
	var _hoisted_21 = { class: "dialog-actions" };
	var _hoisted_22 = ["disabled"];
	function render(_ctx, _cache, $props, $setup, $data, $options) {
		const _component_ConnectionToolbar = resolveComponent("ConnectionToolbar");
		const _component_MotionCommandLayout = resolveComponent("MotionCommandLayout");
		const _component_JointSliderPanel = resolveComponent("JointSliderPanel");
		const _component_Teaching = resolveComponent("Teaching");
		const _component_TerminalPanel = resolveComponent("TerminalPanel");
		return openBlock(), createElementBlock("div", {
			class: "prototype-stage",
			"data-edition": _ctx.edition
		}, [createBaseVNode("main", {
			class: "workbench-shell",
			"aria-label": "机械臂工作台",
			inert: Boolean(_ctx.bench.dialog.value)
		}, [
			createBaseVNode("section", _hoisted_3, [
				createBaseVNode("div", _hoisted_4, [_cache[7] || (_cache[7] = createStaticVNode("<svg class=\"test-brand-mark\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\"><path d=\"M4 20h10M6 20v-2a3 3 0 0 1 6 0v2M9 15 6 9M8 6l7 2\"></path><circle cx=\"6\" cy=\"6.5\" r=\"2.5\"></circle><circle cx=\"17\" cy=\"8.5\" r=\"2\"></circle><path d=\"M17 10.5V13m-2 4-1-2 3-2 3 2-1 2\"></path></svg>", 1)), createBaseVNode("span", {
					class: "test-project-name",
					title: "v" + _ctx.version
				}, "机械臂工作台", 8, _hoisted_5)]),
				createBaseVNode("nav", _hoisted_6, [(openBlock(true), createElementBlock(Fragment, null, renderList(_ctx.pages, (label, page) => {
					return openBlock(), createElementBlock("button", {
						key: page,
						type: "button",
						class: "test-navigation-item",
						"aria-current": _ctx.activePage === page ? "page" : null,
						onClick: ($event) => _ctx.activePage = page
					}, toDisplayString(label), 9, _hoisted_7);
				}), 128))]),
				createBaseVNode("div", {
					class: "test-node-status",
					role: "group",
					"aria-label": "节点状态",
					title: _ctx.bench.statusChannelLabel.value
				}, [
					_cache[9] || (_cache[9] = createBaseVNode("span", { class: "test-node-label" }, "节点状态", -1)),
					createBaseVNode("span", { class: normalizeClass(["test-node-collection", { alert: _ctx.fault || _ctx.state.serviceOffline }]) }, toDisplayString(_ctx.nodeLabel), 3),
					createBaseVNode("ul", _hoisted_9, [(openBlock(true), createElementBlock(Fragment, null, renderList(_ctx.nodes, (node) => {
						return openBlock(), createElementBlock("li", {
							key: node.id,
							class: "test-node-item",
							title: node.title,
							"data-status": node.state,
							"aria-label": node.title
						}, [_cache[8] || (_cache[8] = createBaseVNode("span", {
							class: "test-node-indicator",
							"aria-hidden": "true"
						}, null, -1)), createBaseVNode("span", null, "J" + toDisplayString(node.id), 1)], 8, _hoisted_10);
					}), 128))])
				], 8, _hoisted_8),
				createBaseVNode("div", _hoisted_11, [createBaseVNode("button", {
					type: "button",
					class: "test-window-action",
					"aria-label": "最小化",
					disabled: !_ctx.desktop,
					title: _ctx.desktop ? "最小化" : "请使用窗口的最小化按钮",
					onClick: _cache[0] || (_cache[0] = ($event) => _ctx.windowAction("minimize"))
				}, [..._cache[10] || (_cache[10] = [createBaseVNode("svg", {
					viewBox: "0 0 12 12",
					"aria-hidden": "true"
				}, [createBaseVNode("path", { d: "M1 6h10" })], -1)])], 8, _hoisted_12), createBaseVNode("button", {
					type: "button",
					class: "test-window-action",
					"aria-label": "关闭",
					disabled: !_ctx.desktop,
					title: _ctx.desktop ? "关闭" : "请使用窗口的关闭按钮",
					onClick: _cache[1] || (_cache[1] = ($event) => _ctx.windowAction("close"))
				}, [..._cache[11] || (_cache[11] = [createBaseVNode("svg", {
					viewBox: "0 0 12 12",
					"aria-hidden": "true"
				}, [createBaseVNode("path", { d: "m2 2 8 8m0-8-8 8" })], -1)])], 8, _hoisted_13)])
			]),
			createBaseVNode("section", _hoisted_14, [createVNode(_component_ConnectionToolbar, { bench: _ctx.bench }, null, 8, ["bench"])]),
			_ctx.activePage === "motion" ? (openBlock(), createElementBlock(Fragment, { key: 0 }, [createBaseVNode("section", _hoisted_15, [createVNode(_component_MotionCommandLayout, { bench: _ctx.bench }, null, 8, ["bench"])]), createBaseVNode("section", _hoisted_16, [createVNode(_component_JointSliderPanel, { bench: _ctx.bench }, null, 8, ["bench"])])], 64)) : createCommentVNode("v-if", true),
			(openBlock(), createBlock(KeepAlive, null, [_ctx.activePage === "teaching" ? (openBlock(), createBlock(_component_Teaching, {
				key: 0,
				bench: _ctx.bench
			}, null, 8, ["bench"])) : createCommentVNode("v-if", true)], 1024)),
			createBaseVNode("section", _hoisted_17, [createVNode(_component_TerminalPanel, { bench: _ctx.bench }, null, 8, ["bench"])])
		], 8, _hoisted_2), _ctx.bench.dialog.value ? (openBlock(), createElementBlock("div", {
			key: 0,
			class: "dialog-backdrop",
			onKeydown: _cache[6] || (_cache[6] = withKeys(($event) => _ctx.bench.finishConfirm(false), ["esc"]))
		}, [createBaseVNode("section", _hoisted_18, [
			createBaseVNode("h2", _hoisted_19, toDisplayString(_ctx.bench.dialog.value.title), 1),
			createBaseVNode("p", null, toDisplayString(_ctx.bench.dialog.value.message), 1),
			_ctx.bench.dialog.value.requiresCheck ? (openBlock(), createElementBlock("label", _hoisted_20, [withDirectives(createBaseVNode("input", {
				"onUpdate:modelValue": _cache[2] || (_cache[2] = ($event) => _ctx.bench.confirmed.value = $event),
				name: "confirmation-check",
				type: "checkbox"
			}, null, 512), [[vModelCheckbox, _ctx.bench.confirmed.value]]), createTextVNode(" " + toDisplayString(_ctx.bench.dialog.value.checkLabel), 1)])) : createCommentVNode("v-if", true),
			createBaseVNode("div", _hoisted_21, [
				_ctx.bench.controls.value.canStop ? (openBlock(), createElementBlock("button", {
					key: 0,
					class: "stop",
					onClick: _cache[3] || (_cache[3] = (...args) => _ctx.stop && _ctx.stop(...args))
				}, "急停")) : createCommentVNode("v-if", true),
				createBaseVNode("button", {
					ref: (el) => el && !_ctx.bench.confirmed.value && el.focus(),
					onClick: _cache[4] || (_cache[4] = ($event) => _ctx.bench.finishConfirm(false))
				}, "取消", 512),
				createBaseVNode("button", {
					class: "accept",
					disabled: _ctx.bench.dialog.value.requiresCheck && !_ctx.bench.confirmed.value,
					onClick: _cache[5] || (_cache[5] = ($event) => _ctx.bench.finishConfirm(true))
				}, toDisplayString(_ctx.bench.dialog.value.action), 9, _hoisted_22)
			])
		])], 32)) : createCommentVNode("v-if", true)], 8, _hoisted_1);
	}
	// ../../test/cs/source/Workbench.vue
	var Workbench_default = /*#__PURE__*/ _plugin_vue_export_helper_default(Workbench_js_vue_type_script_src_true_lang_default, [["render", render], ["__file", "D:/Desktop/t3/test/cs/source/Workbench.vue"]]);
	// ../../test/cs/runtime/main.js
	var edition = document.documentElement.dataset.edition === "ros2" ? "ros2" : "local";
	createApp(Workbench_default, {
		edition,
		version: edition === "ros2" ? "2.0.5" : "3.0.5"
	}).mount("#app");
})();
