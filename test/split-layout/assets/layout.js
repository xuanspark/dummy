(function() {
	// host-pc/frontend/node_modules/@vue/shared/dist/shared.esm-bundler.js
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
	// host-pc/frontend/node_modules/@vue/reactivity/dist/reactivity.esm-bundler.js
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
	// host-pc/frontend/node_modules/@vue/runtime-core/dist/runtime-core.esm-bundler.js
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
	function resolveDynamicComponent(component) {
		if (isString(component)) return resolveAsset(COMPONENTS, component, false) || component;
		else return component || NULL_DYNAMIC_COMPONENT;
	}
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
				version: version$1,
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
	var version$1 = "3.5.46";
	// host-pc/frontend/node_modules/@vue/runtime-dom/dist/runtime-dom.esm-bundler.js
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
	// test/cs/source/api.js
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
	// test/split-layout/runtime/api.js
	var clone = (value) => JSON.parse(JSON.stringify(value));
	var storageKey = "t3-split-layout-programs-v1";
	var status = {
		simulation: true,
		connected: true,
		enabled: true,
		homed: true,
		teaching: false,
		active: false,
		active_task_id: null,
		queue: 0,
		state: "NORMAL",
		fault: "none",
		requires_review: false,
		joints_deg: [...home],
		hand_percent: 0,
		hand_reference: true,
		hand_online: true,
		hand_calibrated: true,
		status_age_ms: 0,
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
	var sequence = 1;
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
		}
		log(`离线任务：${state === "succeeded" ? "完成" : "已停止"}，未连接真实设备`);
	}
	function readStatus() {
		const task = tasks.get(status.active_task_id);
		if (task?.state === "running") {
			const fraction = Math.min(1, (Date.now() - task.started_ms) / task.duration_ms);
			task.completed_points = Math.floor(task.total_points * fraction);
			task.current_index = Math.min(task.total_points - 1, task.completed_points);
			if (fraction === 1) finish(task, "succeeded");
		}
		return clone(status);
	}
	function readTask(id) {
		return clone(tasks.get(id) || null);
	}
	function validatePoint(point) {
		if (!Array.isArray(point.joints_deg) || point.joints_deg.length !== 6 || point.joints_deg.some((value, index) => !Number.isFinite(value) || value < jointLimits[index][0] || value > jointLimits[index][1])) throw new Error("关节目标超出允许范围");
		if (!Number.isFinite(point.speed) || point.speed <= 0 || point.speed > 30) throw new Error("速度请输入大于0且不超过30的数值");
	}
	function startTask(points, loops = 1) {
		if (status.active_task_id) throw new Error("已有离线任务正在运行");
		if (!status.enabled || status.teaching || status.state !== "NORMAL") throw new Error("当前演示状态不允许运动");
		if (!points.length) throw new Error("请先添加点位");
		points.forEach(validatePoint);
		if (!Number.isInteger(loops) || loops < 1) throw new Error("循环次数必须是正整数");
		const id = `offline-${Date.now()}-${sequence++}`;
		const task = {
			id,
			state: "running",
			completed_points: 0,
			current_index: 0,
			current_loop: 1,
			total_points: points.length * loops,
			loops,
			started_ms: Date.now(),
			duration_ms: Math.max(2500, points.length * loops * 800),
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
		if (path === "/device/commands") return { commands: [
			"#STATUS",
			"#GETJPOS",
			"#GETSPEED",
			"!START",
			"!HOME",
			"!STOP",
			"!RESUME",
			"!HD_O",
			"!HD_C",
			"!HD_POS"
		].map((name) => ({
			name,
			example: name === "!HD_POS" ? "!HD_POS 50" : name,
			description: "离线交互示例，不发送设备指令",
			readonly: name.startsWith("#")
		})) };
		if (path === "/device/ports") return { ports: [{
			device: "离线演示",
			description: "本地交互示例"
		}] };
		if (path === "/device/connect") {
			status.connected = true;
			return {
				status: readStatus(),
				message: "已连接离线示例，不访问真实串口"
			};
		}
		if (path === "/device/disconnect") {
			if (status.active_task_id) throw new Error("请先结束离线任务");
			status.connected = false;
			return {
				status: readStatus(),
				message: "已断开离线示例"
			};
		}
		if (path === "/device/command") {
			const command = String(body?.command || "").trim();
			if (!command) throw new Error("请输入指令");
			log(command, "tx");
			if (command === "!START") status.enabled = true;
			else if (command === "!CLOSE") {
				status.enabled = false;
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
			else if (command === "!HD_O") {
				status.hand_percent = 100;
				status.hand_reference = true;
			} else if (command === "!HD_C") status.hand_percent = 0;
			else if (command.startsWith("!HD_POS ")) {
				const value = Number(command.split(" ")[1]);
				if (!Number.isFinite(value) || value < 0 || value > 100) throw new Error("手爪开度范围为0～100");
				status.hand_percent = value;
			} else if (command === "!STOP") {
				const task = tasks.get(status.active_task_id);
				if (task) finish(task, "stopped");
				status.state = "EMERGENCY_STOP";
			} else if (command === "!RESUME") status.state = "NORMAL";
			const response = command === "#GETJPOS" ? `离线示例关节位置：${status.joints_deg.join(" ")}` : command === "#STATUS" ? `离线示例状态：${status.state}` : `离线演示：${command} 已处理`;
			log(response);
			return {
				id: sequence++,
				command,
				lines: [response],
				message: "离线交互完成，未发送设备指令"
			};
		}
		if (path === "/teach/mode") {
			status.teaching = Boolean(body.enabled);
			return { message: status.teaching ? "已进入离线示教" : "已结束离线示教" };
		}
		if (path === "/motion" && method === "POST") return startTask([body]);
		if (parts[0] === "tasks") {
			const task = tasks.get(parts[1]);
			if (!task) throw new Error("离线任务不存在");
			if (parts[2] === "control") {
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
			if (parts.length === 1 && method === "GET") return clone(programs);
			if (method === "GET") {
				if (!program) throw new Error("示教程序不存在");
				return clone(program);
			}
			if (parts[2] === "record") {
				if (!program) throw new Error("示教程序不存在");
				program.points.push({
					...newPoint(),
					joints_deg: [...status.joints_deg],
					hand_action: url.searchParams.get("include_hand") === "true" ? "percent" : "none",
					hand_percent: status.hand_percent
				});
				program.revision++;
				save();
				return clone(program);
			}
			if (parts[2] === "run") {
				if (!program) throw new Error("示教程序不存在");
				return startTask(program.points.slice(body.start_index || 0), body.loops || 1);
			}
			if (!["POST", "PUT"].includes(method)) throw new Error("离线预览暂不支持该操作");
			if (method === "PUT" && (!program || body.expected_revision !== program.revision)) throw new Error("程序已变化，请重新载入");
			if (!body.name?.trim()) throw new Error("请输入程序名称");
			if (!Array.isArray(body.points) || body.points.length > 1e3) throw new Error("点位数量不符合要求");
			body.points.forEach(validatePoint);
			const value = {
				id: program?.id || `program-${Date.now()}-${sequence++}`,
				name: body.name.trim(),
				note: body.note || "",
				points: clone(body.points),
				revision: (program?.revision || 0) + 1
			};
			if (program) Object.assign(program, value);
			else programs.push(value);
			save();
			return clone(value);
		}
		throw new Error(`离线预览尚未实现此接口：${path}`);
	}
	// test/cs/source/controls.mjs
	var terminalStates = /* @__PURE__ */ new Set([
		"succeeded",
		"failed",
		"stopped",
		"canceled",
		"interrupted"
	]);
	function controlState(status = {}, task = null) {
		const taskActive = Boolean(status.active_task_id);
		const taskState = task?.id === status.active_task_id ? task?.state : null;
		const emergency = status.state === "EMERGENCY_STOP";
		const pending = status.state === "PAUSE_PENDING";
		const paused = !emergency && !pending && (status.state === "PAUSED" || taskActive && taskState === "paused");
		const fault = status.fault && !["none", "unknown"].includes(status.fault);
		const offline = (status.nodes || []).some((node) => !node.online);
		const blocked = !status.connected || fault || offline || status.teaching;
		const moving = Boolean(status.active || status.queue || taskActive && !terminalStates.has(taskState));
		return {
			emergency,
			pending,
			paused,
			canStop: Boolean(status.connected),
			canPause: Boolean(!blocked && !status.requires_review && !emergency && !pending && !paused && moving),
			canResume: Boolean(!blocked && (emergency ? !taskActive && !status.active && !status.queue : paused && !status.requires_review)),
			resumeLabel: emergency ? "解除急停" : "继续运行",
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
		if (status.teaching) return "拖动示教";
		if (status.active_task_id || status.active) return task?.state === "dwelling" ? "点位停留" : "运行中";
		return status.enabled ? "已使能 · 就绪" : "已失能 · 待机";
	}
	// test/cs/source/diagnostics.mjs
	var faultNames = {
		node_safety_latched: "CAN通信安全锁存",
		hand_feedback_timeout: "手爪反馈超时",
		arm_feedback_timeout: "关节反馈超时"
	};
	function activeFault(status = {}) {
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
		return Boolean(status.connected && status.enabled && !busy && !status.teaching && !status.active && !status.active_task_id && !status.queue && !control.pending && !control.paused && !activeFault(status));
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
	// test/cs/source/statusChannel.mjs
	var channelNames = {
		connecting: "WebSocket连接中",
		live: "WebSocket已连接",
		reconnecting: "HTTP兜底 · WebSocket重连中",
		polling: "HTTP轮询",
		stopped: "状态订阅已停止"
	};
	// test/cs/runtime/statusUpdates.js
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
	// test/cs/source/deviceConnection.mjs
	function syncConnectionStatus(connection, status) {
		if (status.simulation || !(status.connected || status.port_open)) return;
		if ((!connection.scanned || connection.ports.length) && typeof status.port === "string" && status.port.trim()) connection.port = status.port;
		if (Number.isSafeInteger(status.baudrate) && status.baudrate > 0) connection.baudrate = status.baudrate;
	}
	function connectionPolicy(status, connection, busy = false) {
		const attached = !status.simulation && Boolean(status.connected || status.port_open);
		const pending = Boolean(connection.phase);
		return {
			attached,
			canEdit: !busy && !pending && !attached,
			canScan: !busy && !pending && !status.simulation,
			canToggle: !busy && !pending && !status.simulation && (attached || Boolean(connection.port.trim())),
			label: connection.phase === "connecting" ? "连接中…" : connection.phase === "disconnecting" ? "断开中…" : attached ? "断开连接" : "连接设备"
		};
	}
	function createDeviceConnection({ connection, getStatus, isBusy, request, perform, applyStatus, refreshStatus, confirm, resetLogs }) {
		async function scan() {
			if (isBusy() || connection.phase || connection.scanning) return;
			return perform(async () => {
				connection.scanning = true;
				try {
					const result = await request("/device/ports");
					connection.ports = result.ports;
					connection.scanned = true;
					if (!result.ports.length) connection.port = "";
					else if (!connection.port.trim()) {
						const current = getStatus().port;
						connection.port = result.ports.find((item) => item.device === current)?.device || result.ports[0]?.device || "";
					}
					return { message: result.ports.length ? `发现 ${result.ports.length} 个串口` : "未发现串口，可重新刷新或手动输入端口" };
				} finally {
					connection.scanning = false;
				}
			});
		}
		async function toggle() {
			if (isBusy() || connection.phase) return;
			let status = getStatus();
			let disconnecting = connectionPolicy(status, connection).attached;
			if (disconnecting && !status.connected) {
				if (!await confirm("断开异常连接", "当前设备状态已过期。断开串口不会证明机械臂已经停止，请先在现场核对状态，再重新连接。")) return;
				if (isBusy() || connection.phase) return;
				status = getStatus();
				disconnecting = connectionPolicy(status, connection).attached;
				if (!disconnecting) return;
			}
			return perform(async () => {
				const port = connection.port.trim();
				if (!disconnecting && !port) throw new Error("请选择或输入设备端口，也可以点击刷新串口");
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
			toggle
		};
	}
	// test/cs/source/terminalLog.mjs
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
			append([row(text, direction, at)]);
		}
		function receive(entries, { sessionId = "legacy" } = {}) {
			let position = positions.get(sessionId) || 0;
			const accepted = [];
			for (const entry of [...entries].sort((left, right) => left.seq - right.seq)) {
				if (!Number.isSafeInteger(entry.seq) || entry.seq <= position) continue;
				position = entry.seq;
				if (entry.source === "poll" && entry.direction !== "error" && !/\bError:/.test(entry.text)) continue;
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
	// test/cs/source/useWorkbench.js
	function useWorkbench(edition) {
		const state = /* @__PURE__ */ reactive({
			status: {},
			health: {},
			task: null,
			busy: false,
			error: "",
			notice: "",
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
			scanned: false
		});
		const connectionControls = computed(() => connectionPolicy(state.status, connection, state.busy));
		const dialog = /* @__PURE__ */ ref(null);
		const confirmed = /* @__PURE__ */ ref(false);
		const controlBusy = /* @__PURE__ */ ref(false);
		let confirmResolve;
		let noticeTimer;
		let lastFaultKey = "";
		const ready = computed(() => state.status.connected && !state.busy && !state.status.active_task_id);
		const canMove = computed(() => movementAllowed(state.status, state.busy));
		const controls = computed(() => controlState(state.status, state.task));
		const robotName = computed(() => robotStateName(state.status, state.task));
		const statusChannelLabel = computed(() => channelNames[state.statusChannel]);
		const terminalLog = createTerminalLog({
			getRows: () => state.logs,
			setRows: (rows) => {
				state.logs = rows;
			}
		});
		const log = terminalLog.log;
		const clearLogs = terminalLog.clear;
		function updateStatus(status) {
			state.status = status;
			syncConnectionStatus(connection, status);
			const fault = activeFault(status);
			if (fault && fault.key !== lastFaultKey) {
				log(fault.title, "error");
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
			},
			onLogs: terminalLog.receive,
			onError: (message) => {
				state.error = message;
			},
			onRecovered: () => {
				if (state.error.startsWith("服务连接失败")) state.error = "";
			},
			onChannel: (value) => {
				state.statusChannel = value;
			},
			getTask: () => state.task
		});
		const refresh = updates.refresh;
		async function perform(action, message) {
			if (state.busy) return;
			state.busy = true;
			state.error = "";
			state.notice = "";
			try {
				const result = await action();
				if (result?.task_id) state.task = await request(`/tasks/${result.task_id}`);
				state.notice = message || result?.message || "操作完成";
				clearTimeout(noticeTimer);
				noticeTimer = setTimeout(() => {
					state.notice = "";
				}, 4500);
				await refresh();
				return result;
			} catch (error) {
				state.error = error.message;
				log(error.message, "error");
				return null;
			} finally {
				state.busy = false;
			}
		}
		function confirm(title, message) {
			confirmed.value = false;
			dialog.value = {
				title,
				message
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
		async function command(value, ask = true) {
			const query = /^#(?:GET|STATUS|ONLINE)/.test(value);
			const urgent = value === "!STOP";
			if (!query && !urgent && ask && !await confirm("确认设备操作", `即将执行 ${value}。请确认机械臂与手爪运动区域已清空；进入示教前请扶稳机械臂。`)) return;
			const action = () => request("/device/command", "POST", {
				command: value,
				confirmed: !query
			});
			if (urgent) {
				try {
					await action();
					await refresh();
				} catch (error) {
					state.error = error.message;
					log(error.message, "error");
				}
				return;
			}
			return perform(action);
		}
		async function control(value) {
			if (value === "stop") {
				if (!state.status.simulation) return command("!STOP", false);
				if (!state.status.active_task_id) return;
				try {
					const result = await request(`/tasks/${state.status.active_task_id}/control`, "POST", { command: "stop" });
					if (state.status.simulation) log(result.message);
					await refresh();
				} catch (error) {
					state.error = error.message;
					log(error.message, "error");
				}
				return;
			}
			if (controlBusy.value) return;
			const policy = controls.value;
			if (value === "pause" && !policy.canPause || value === "resume" && !policy.canResume) {
				state.error = value === "pause" ? "当前状态不能暂停，请核对设备反馈" : "当前状态不能恢复，请核对设备及残留任务";
				return;
			}
			controlBusy.value = true;
			try {
				const identifier = state.status.active_task_id || null;
				if (value === "resume") {
					const emergency = controls.value.emergency;
					if (!await confirm(emergency ? "解除急停" : "继续已暂停动作", emergency ? "请核对故障已处理、手已离开运动区且没有残留动作或队列。解除急停不等于重新开始程序；程序不会自动重放。" : "将继续当前暂停的动作或任务，请确认已松手且运动区域安全。")) return;
					if (!controls.value.canResume || controls.value.emergency !== emergency || (state.status.active_task_id || null) !== identifier) throw new Error("设备状态已变化，本次未发送恢复指令，请重新核对");
				}
				const result = identifier ? await request(`/tasks/${identifier}/control`, "POST", { command: value }) : await request("/device/command", "POST", {
					command: value === "pause" ? "!PAUSE" : "!RESUME",
					confirmed: true
				});
				if (state.status.simulation) log(result.message);
				await refresh();
			} catch (error) {
				state.error = error.message;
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
			log(`${edition === "ros2" ? "ROS 2 版" : "普通版"}工作台已就绪，请连接设备`);
			updates.start();
			scan();
			request("/device/commands").then((result) => {
				state.commands = result.commands || [];
			}).catch((error) => {
				log(`命令补全暂不可用：${error.message}`, "system");
			});
		});
		onUnmounted(() => {
			updates.stop();
			clearTimeout(noticeTimer);
			finishConfirm(false);
		});
		return {
			state,
			connection,
			connectionControls,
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
			perform,
			confirm,
			finishConfirm,
			scan,
			connect,
			command,
			control,
			exportLogs,
			exportFault
		};
	}
	// test/cs/source/components/Icon.vue
	var _hoisted_1$7 = {
		viewBox: "0 0 24 24",
		fill: "none",
		stroke: "currentColor",
		"stroke-width": "1.65",
		"stroke-linecap": "round",
		"stroke-linejoin": "round",
		"aria-hidden": "true"
	};
	var _hoisted_2$7 = ["d"];
	var _sfc_main = {
		__name: "Icon",
		props: { name: {
			type: String,
			default: "grid"
		} },
		setup(__props) {
			const paths = {
				grid: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
				sliders: "M4 4v16 M12 4v16 M20 4v16 M1 8h6 M9 16h6 M17 8h6",
				motion: "M4 18h16 M6 18v-5l6-4 4 3 M12 9l-2-5 4-2 3 5-5 2 M16 12l4-2 2 3-3 2",
				teach: "M5 4h14v17H5z M9 2h6v4H9z M9 11h6 M9 15h6",
				plug: "M8 3v5 M16 3v5 M6 8h12v4a6 6 0 0 1-6 6v3 M8 21h8",
				terminal: "m4 6 5 6-5 6 M12 18h8",
				refresh: "M20 7v5h-5 M4 17v-5h5 M5 8a8 8 0 0 1 14-2l1 6 M4 12l1 6a8 8 0 0 0 14-2",
				arrow: "M4 12h16 M14 6l6 6-6 6",
				plus: "M12 5v14 M5 12h14",
				play: "m8 4 12 8-12 8z",
				pause: "M8 5v14 M16 5v14",
				stop: "M5 5h14v14H5z",
				save: "M4 3h13l4 4v14H3V3h1 M7 3v6h10V3 M7 21v-8h10v8",
				point: "M12 3v4 M12 17v4 M3 12h4 M17 12h4 M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0",
				check: "m5 12 4 4L19 6",
				info: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M12 11v6 M12 7v1",
				close: "m6 6 12 12 M18 6 6 18",
				chevron: "m9 5 7 7-7 7",
				clock: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M12 7v5l3 2"
			};
			return (_ctx, _cache) => {
				return openBlock(), createElementBlock("svg", _hoisted_1$7, [createBaseVNode("path", { d: paths[__props.name] || paths.grid }, null, 8, _hoisted_2$7)]);
			};
		}
	};
	// test/cs/source/Integrated/BasicSettings/BasicSettings.js?vue&type=script&src=true&lang.js
	var BasicSettings_js_vue_type_script_src_true_lang_default = /* @__PURE__ */ defineComponent({
		components: { Icon: _sfc_main },
		props: { bench: {
			type: Object,
			required: true
		} },
		setup(props) {
			const queries = [
				{
					name: "系统状态",
					title: "STATUS",
					command: "#STATUS",
					tone: "slate"
				},
				{
					name: "关节位置",
					title: "GETJPOS",
					command: "#GETJPOS",
					tone: "blue"
				},
				{
					name: "笛卡尔位姿",
					title: "GETLPOS",
					command: "#GETLPOS",
					tone: "purple"
				},
				{
					name: "当前速度",
					title: "GETSPEED",
					command: "#GETSPEED",
					tone: "green"
				},
				{
					name: "命令模式",
					title: "GETCMDMODE",
					command: "#GETCMDMODE",
					tone: "orange"
				}
			];
			const offsetNode = /* @__PURE__ */ ref("all");
			const rebootNode = /* @__PURE__ */ ref("all");
			const onlineNode = /* @__PURE__ */ ref("all");
			const current = /* @__PURE__ */ ref(.5);
			const limit = /* @__PURE__ */ reactive({
				node: "all",
				acc: 10,
				speed: 5,
				current: .5
			});
			const pid = /* @__PURE__ */ reactive({
				node: "all",
				kp: 30,
				ki: 0,
				kd: 20,
				kv: 0
			});
			const limitQuery = /* @__PURE__ */ reactive({
				node: "all",
				parameter: ""
			});
			const pidQuery = /* @__PURE__ */ reactive({
				node: "all",
				parameter: ""
			});
			const light = /* @__PURE__ */ reactive({
				mode: 11,
				red: 100,
				green: 130,
				blue: 255
			});
			const modes = [
				"关闭",
				"红色",
				"橙色",
				"黄色",
				"绿色",
				"青色",
				"蓝色",
				"紫色",
				"自定义",
				"彩虹流水",
				"白色呼吸",
				"自动模式"
			];
			const nodes = (value) => value === "all" ? [
				1,
				2,
				3,
				4,
				5,
				6,
				7
			] : [Number(value)];
			const send = (command) => props.bench.command(command);
			async function sendCommands(commands) {
				const query = commands.every((value) => value.startsWith("#GET"));
				if (!query && !await props.bench.confirm("确认写入节点参数", `将依次发送 ${commands.length} 条参数写入指令。请确认节点和各参数正确；若中途失败将停止后续写入，已成功写入的节点保留结果。`)) return;
				return props.bench.perform(async () => {
					let result;
					for (const command of commands) result = await request("/device/command", "POST", {
						command,
						confirmed: !query
					});
					return result;
				}, query ? "参数已回读，请查看终端" : "节点参数已写入并获得设备应答");
			}
			const writeLimit = () => sendCommands(nodes(limit.node).map((node) => `#SETLIMIT ${node} ${limit.acc} ${limit.speed} ${limit.current}`));
			const writePid = () => sendCommands(nodes(pid.node).map((node) => `#SETPID ${node} ${pid.kp} ${pid.ki} ${pid.kd} ${pid.kv}`));
			function queryParameters(prefix, values) {
				if (!values.parameter) return send(`${prefix} ${values.node}`);
				return sendCommands(nodes(values.node).map((node) => `${prefix} ${node} ${values.parameter}`));
			}
			return {
				queries,
				offsetNode,
				rebootNode,
				onlineNode,
				current,
				limit,
				pid,
				limitQuery,
				pidQuery,
				light,
				modes,
				send,
				writeLimit,
				writePid,
				queryParameters
			};
		}
	});
	// test/cs/pages/BasicSettings/page.html?vue&type=template&src=2a006401&scoped=2a006401&lang.js
	var _hoisted_1$6 = { class: "basic-layout" };
	var _hoisted_2$6 = {
		class: "query-line",
		"aria-label": "状态查询"
	};
	var _hoisted_3$6 = ["disabled", "onClick"];
	var _hoisted_4$6 = {
		class: "maintenance-line",
		"aria-label": "零点标定与设备维护"
	};
	var _hoisted_5$5 = ["disabled"];
	var _hoisted_6$5 = { class: "command-field offset-field" };
	var _hoisted_7$5 = ["disabled"];
	var _hoisted_8$5 = ["value"];
	var _hoisted_9$5 = ["disabled"];
	var _hoisted_10$5 = ["disabled"];
	var _hoisted_11$5 = { class: "command-field reboot-field" };
	var _hoisted_12$4 = ["disabled"];
	var _hoisted_13$3 = ["value"];
	var _hoisted_14$3 = { class: "command-field parameter-query" };
	var _hoisted_15$3 = ["disabled"];
	var _hoisted_16$3 = ["value"];
	var _hoisted_17$3 = { class: "command-field parameter-query pid-query" };
	var _hoisted_18$3 = ["disabled"];
	var _hoisted_19$3 = ["value"];
	var _hoisted_20$3 = {
		class: "parameter-write-line",
		"aria-label": "节点参数写入"
	};
	var _hoisted_21$3 = ["disabled"];
	var _hoisted_22$3 = ["value"];
	var _hoisted_23$3 = ["disabled"];
	var _hoisted_24$2 = ["value"];
	var _hoisted_25$2 = ["onUpdate:modelValue", "aria-label"];
	var _hoisted_26$2 = {
		class: "lighting-line",
		"aria-label": "灯光和节点状态"
	};
	var _hoisted_27$2 = { class: "command-field light-mode-field" };
	var _hoisted_28$2 = ["disabled"];
	var _hoisted_29$2 = ["disabled"];
	var _hoisted_30$2 = ["disabled"];
	var _hoisted_31$2 = ["value"];
	var _hoisted_32$2 = ["disabled"];
	var _hoisted_33$2 = ["onUpdate:modelValue", "aria-label"];
	var _hoisted_34$2 = { class: "command-field online-field" };
	var _hoisted_35$2 = ["disabled"];
	var _hoisted_36$2 = ["value"];
	function render$6(_ctx, _cache, $props, $setup, $data, $options) {
		return openBlock(), createElementBlock("div", _hoisted_1$6, [
			createBaseVNode("section", _hoisted_2$6, [(openBlock(true), createElementBlock(Fragment, null, renderList(_ctx.queries, (item) => {
				return openBlock(), createElementBlock("button", {
					key: item.command,
					class: normalizeClass(["quick", `tone-${item.tone}`]),
					disabled: !_ctx.bench.ready.value,
					onClick: ($event) => _ctx.send(item.command)
				}, [createBaseVNode("b", null, toDisplayString(item.title), 1), createBaseVNode("span", null, toDisplayString(item.name), 1)], 10, _hoisted_3$6);
			}), 128))]),
			createBaseVNode("section", _hoisted_4$6, [
				createBaseVNode("button", {
					class: "quick tone-green",
					disabled: !_ctx.bench.ready.value,
					onClick: _cache[0] || (_cache[0] = ($event) => _ctx.send("!CALIBRATION"))
				}, [..._cache[28] || (_cache[28] = [createBaseVNode("b", null, "CALIB", -1), createBaseVNode("span", null, "零点标定", -1)])], 8, _hoisted_5$5),
				createBaseVNode("div", _hoisted_6$5, [createBaseVNode("button", {
					class: "segment-label tone-purple",
					disabled: !_ctx.bench.ready.value,
					onClick: _cache[1] || (_cache[1] = ($event) => _ctx.send(`#OFFSET_J ${_ctx.offsetNode}`))
				}, [..._cache[29] || (_cache[29] = [createBaseVNode("b", null, "OFFSET", -1), createBaseVNode("span", null, "设置零点偏移", -1)])], 8, _hoisted_7$5), withDirectives(createBaseVNode("select", {
					"onUpdate:modelValue": _cache[2] || (_cache[2] = ($event) => _ctx.offsetNode = $event),
					"aria-label": "偏移节点"
				}, [_cache[30] || (_cache[30] = createBaseVNode("option", { value: "all" }, "ALL", -1)), (openBlock(), createElementBlock(Fragment, null, renderList(7, (n) => {
					return createBaseVNode("option", {
						key: n,
						value: n
					}, "J" + toDisplayString(n), 9, _hoisted_8$5);
				}), 64))], 512), [[vModelSelect, _ctx.offsetNode]])]),
				createBaseVNode("button", {
					class: "quick tone-blue",
					disabled: !_ctx.bench.ready.value,
					onClick: _cache[3] || (_cache[3] = ($event) => _ctx.send("!HD_ZERO"))
				}, [..._cache[31] || (_cache[31] = [createBaseVNode("b", null, "HD ZERO", -1), createBaseVNode("span", null, "手爪标定", -1)])], 8, _hoisted_9$5),
				createBaseVNode("form", {
					class: "command-field current-field",
					onSubmit: _cache[5] || (_cache[5] = withModifiers(($event) => _ctx.send(`!HD_I ${_ctx.current}`), ["prevent"]))
				}, [
					createBaseVNode("button", {
						class: "segment-label tone-teal",
						disabled: !_ctx.bench.ready.value
					}, [..._cache[32] || (_cache[32] = [createBaseVNode("b", null, "HD_I", -1), createBaseVNode("span", null, "设置手爪电流", -1)])], 8, _hoisted_10$5),
					withDirectives(createBaseVNode("input", {
						"onUpdate:modelValue": _cache[4] || (_cache[4] = ($event) => _ctx.current = $event),
						type: "number",
						min: "0.01",
						max: "2",
						step: "0.01",
						"aria-label": "手爪电流",
						required: ""
					}, null, 512), [[
						vModelText,
						_ctx.current,
						void 0,
						{ number: true }
					]]),
					_cache[33] || (_cache[33] = createBaseVNode("span", { class: "field-unit" }, "A", -1))
				], 32),
				createBaseVNode("div", _hoisted_11$5, [createBaseVNode("button", {
					class: "segment-label tone-orange",
					disabled: !_ctx.bench.ready.value,
					onClick: _cache[6] || (_cache[6] = ($event) => _ctx.send(_ctx.rebootNode === "all" ? "#REBOOT" : `#REBOOT ${_ctx.rebootNode}`))
				}, [..._cache[34] || (_cache[34] = [createBaseVNode("b", null, "REBOOT", -1), createBaseVNode("span", null, "重启设备", -1)])], 8, _hoisted_12$4), withDirectives(createBaseVNode("select", {
					"onUpdate:modelValue": _cache[7] || (_cache[7] = ($event) => _ctx.rebootNode = $event),
					"aria-label": "重启节点"
				}, [
					_cache[35] || (_cache[35] = createBaseVNode("option", { value: "all" }, "ALL", -1)),
					_cache[36] || (_cache[36] = createBaseVNode("option", { value: "0" }, "REF", -1)),
					(openBlock(), createElementBlock(Fragment, null, renderList(7, (n) => {
						return createBaseVNode("option", {
							key: n,
							value: n
						}, "J" + toDisplayString(n), 9, _hoisted_13$3);
					}), 64))
				], 512), [[vModelSelect, _ctx.rebootNode]])]),
				_cache[43] || (_cache[43] = createBaseVNode("span", { class: "line-separator" }, null, -1)),
				createBaseVNode("div", _hoisted_14$3, [
					createBaseVNode("button", {
						class: "segment-label tone-blue",
						disabled: !_ctx.bench.ready.value,
						onClick: _cache[8] || (_cache[8] = ($event) => _ctx.queryParameters("#GETLIMIT", _ctx.limitQuery))
					}, [..._cache[37] || (_cache[37] = [createBaseVNode("b", null, "GETLIMIT", -1), createBaseVNode("span", null, "查询运动限制", -1)])], 8, _hoisted_15$3),
					withDirectives(createBaseVNode("select", {
						"onUpdate:modelValue": _cache[9] || (_cache[9] = ($event) => _ctx.limitQuery.node = $event),
						"aria-label": "运动限制查询节点"
					}, [_cache[38] || (_cache[38] = createBaseVNode("option", { value: "all" }, "ALL", -1)), (openBlock(), createElementBlock(Fragment, null, renderList(7, (n) => {
						return createBaseVNode("option", {
							key: n,
							value: n
						}, "J" + toDisplayString(n), 9, _hoisted_16$3);
					}), 64))], 512), [[vModelSelect, _ctx.limitQuery.node]]),
					withDirectives(createBaseVNode("select", {
						"onUpdate:modelValue": _cache[10] || (_cache[10] = ($event) => _ctx.limitQuery.parameter = $event),
						"aria-label": "运动限制查询参数"
					}, [..._cache[39] || (_cache[39] = [
						createBaseVNode("option", { value: "" }, "ALL", -1),
						createBaseVNode("option", null, "ACC", -1),
						createBaseVNode("option", null, "SPEED", -1),
						createBaseVNode("option", null, "CURRENT", -1)
					])], 512), [[vModelSelect, _ctx.limitQuery.parameter]])
				]),
				createBaseVNode("div", _hoisted_17$3, [
					createBaseVNode("button", {
						class: "segment-label tone-purple",
						disabled: !_ctx.bench.ready.value,
						onClick: _cache[11] || (_cache[11] = ($event) => _ctx.queryParameters("#GETPID", _ctx.pidQuery))
					}, [..._cache[40] || (_cache[40] = [createBaseVNode("b", null, "GETPID", -1), createBaseVNode("span", null, "查询控制参数", -1)])], 8, _hoisted_18$3),
					withDirectives(createBaseVNode("select", {
						"onUpdate:modelValue": _cache[12] || (_cache[12] = ($event) => _ctx.pidQuery.node = $event),
						"aria-label": "控制参数查询节点"
					}, [_cache[41] || (_cache[41] = createBaseVNode("option", { value: "all" }, "ALL", -1)), (openBlock(), createElementBlock(Fragment, null, renderList(7, (n) => {
						return createBaseVNode("option", {
							key: n,
							value: n
						}, "J" + toDisplayString(n), 9, _hoisted_19$3);
					}), 64))], 512), [[vModelSelect, _ctx.pidQuery.node]]),
					withDirectives(createBaseVNode("select", {
						"onUpdate:modelValue": _cache[13] || (_cache[13] = ($event) => _ctx.pidQuery.parameter = $event),
						"aria-label": "控制参数查询参数"
					}, [..._cache[42] || (_cache[42] = [
						createBaseVNode("option", { value: "" }, "ALL", -1),
						createBaseVNode("option", null, "KP", -1),
						createBaseVNode("option", null, "KI", -1),
						createBaseVNode("option", null, "KD", -1),
						createBaseVNode("option", null, "KV", -1)
					])], 512), [[vModelSelect, _ctx.pidQuery.parameter]])
				])
			]),
			createBaseVNode("section", _hoisted_20$3, [createBaseVNode("form", {
				class: "command-field parameter-set limit-set",
				onSubmit: _cache[18] || (_cache[18] = withModifiers((...args) => _ctx.writeLimit && _ctx.writeLimit(...args), ["prevent"]))
			}, [
				createBaseVNode("button", {
					class: "segment-label tone-blue",
					disabled: !_ctx.bench.ready.value
				}, [..._cache[44] || (_cache[44] = [createBaseVNode("b", null, "SETLIMIT", -1), createBaseVNode("span", null, "设置运动限制", -1)])], 8, _hoisted_21$3),
				withDirectives(createBaseVNode("select", {
					"onUpdate:modelValue": _cache[14] || (_cache[14] = ($event) => _ctx.limit.node = $event),
					"aria-label": "运动限制写入节点"
				}, [_cache[45] || (_cache[45] = createBaseVNode("option", { value: "all" }, "ALL", -1)), (openBlock(), createElementBlock(Fragment, null, renderList(7, (n) => {
					return createBaseVNode("option", {
						key: n,
						value: n
					}, "J" + toDisplayString(n), 9, _hoisted_22$3);
				}), 64))], 512), [[vModelSelect, _ctx.limit.node]]),
				createBaseVNode("label", null, [_cache[46] || (_cache[46] = createBaseVNode("span", null, "ACC", -1)), withDirectives(createBaseVNode("input", {
					"onUpdate:modelValue": _cache[15] || (_cache[15] = ($event) => _ctx.limit.acc = $event),
					type: "number",
					min: 1 / 51200,
					max: "1000",
					step: "any",
					"aria-label": "加速度限制",
					required: ""
				}, null, 512), [[
					vModelText,
					_ctx.limit.acc,
					void 0,
					{ number: true }
				]])]),
				createBaseVNode("label", null, [_cache[47] || (_cache[47] = createBaseVNode("span", null, "SPEED", -1)), withDirectives(createBaseVNode("input", {
					"onUpdate:modelValue": _cache[16] || (_cache[16] = ($event) => _ctx.limit.speed = $event),
					type: "number",
					min: "0",
					max: "30",
					step: "0.1",
					"aria-label": "速度限制",
					required: ""
				}, null, 512), [[
					vModelText,
					_ctx.limit.speed,
					void 0,
					{ number: true }
				]])]),
				createBaseVNode("label", null, [_cache[48] || (_cache[48] = createBaseVNode("span", null, "CURRENT", -1)), withDirectives(createBaseVNode("input", {
					"onUpdate:modelValue": _cache[17] || (_cache[17] = ($event) => _ctx.limit.current = $event),
					type: "number",
					min: "0.001",
					max: "3.3",
					step: "0.001",
					"aria-label": "电流限制",
					required: ""
				}, null, 512), [[
					vModelText,
					_ctx.limit.current,
					void 0,
					{ number: true }
				]])])
			], 32), createBaseVNode("form", {
				class: "command-field parameter-set pid-set",
				onSubmit: _cache[20] || (_cache[20] = withModifiers((...args) => _ctx.writePid && _ctx.writePid(...args), ["prevent"]))
			}, [
				createBaseVNode("button", {
					class: "segment-label tone-purple",
					disabled: !_ctx.bench.ready.value
				}, [..._cache[49] || (_cache[49] = [createBaseVNode("b", null, "SETPID", -1), createBaseVNode("span", null, "设置控制参数", -1)])], 8, _hoisted_23$3),
				withDirectives(createBaseVNode("select", {
					"onUpdate:modelValue": _cache[19] || (_cache[19] = ($event) => _ctx.pid.node = $event),
					"aria-label": "PID 写入节点"
				}, [_cache[50] || (_cache[50] = createBaseVNode("option", { value: "all" }, "ALL", -1)), (openBlock(), createElementBlock(Fragment, null, renderList(7, (n) => {
					return createBaseVNode("option", {
						key: n,
						value: n
					}, "J" + toDisplayString(n), 9, _hoisted_24$2);
				}), 64))], 512), [[vModelSelect, _ctx.pid.node]]),
				(openBlock(), createElementBlock(Fragment, null, renderList([
					"kp",
					"ki",
					"kd",
					"kv"
				], (key) => {
					return createBaseVNode("label", { key }, [createBaseVNode("span", null, toDisplayString(key.toUpperCase()), 1), withDirectives(createBaseVNode("input", {
						"onUpdate:modelValue": ($event) => _ctx.pid[key] = $event,
						type: "number",
						min: "0",
						max: "2147483647",
						step: "1",
						"aria-label": key.toUpperCase(),
						required: ""
					}, null, 8, _hoisted_25$2), [[
						vModelText,
						_ctx.pid[key],
						void 0,
						{ number: true }
					]])]);
				}), 64))
			], 32)]),
			createBaseVNode("section", _hoisted_26$2, [
				createBaseVNode("div", _hoisted_27$2, [
					createBaseVNode("button", {
						class: "segment-label tone-teal",
						disabled: !_ctx.bench.ready.value,
						onClick: _cache[21] || (_cache[21] = ($event) => _ctx.send("!RGB_ON"))
					}, [..._cache[51] || (_cache[51] = [createBaseVNode("b", null, "RGB ON", -1), createBaseVNode("span", null, "打开灯光", -1)])], 8, _hoisted_28$2),
					createBaseVNode("button", {
						class: "segment-label tone-gray",
						disabled: !_ctx.bench.ready.value,
						onClick: _cache[22] || (_cache[22] = ($event) => _ctx.send("!RGB_OFF"))
					}, [..._cache[52] || (_cache[52] = [createBaseVNode("b", null, "RGB OFF", -1), createBaseVNode("span", null, "关闭灯光", -1)])], 8, _hoisted_29$2),
					createBaseVNode("button", {
						class: "segment-label tone-purple",
						disabled: !_ctx.bench.ready.value,
						onClick: _cache[23] || (_cache[23] = ($event) => _ctx.send(`!RGB_MODE ${_ctx.light.mode}`))
					}, [..._cache[53] || (_cache[53] = [createBaseVNode("b", null, "MODE", -1), createBaseVNode("span", null, "设置灯效模式", -1)])], 8, _hoisted_30$2),
					withDirectives(createBaseVNode("select", {
						"onUpdate:modelValue": _cache[24] || (_cache[24] = ($event) => _ctx.light.mode = $event),
						"aria-label": "灯效模式"
					}, [(openBlock(true), createElementBlock(Fragment, null, renderList(_ctx.modes, (name, index) => {
						return openBlock(), createElementBlock("option", {
							key: index,
							value: index
						}, toDisplayString(index) + " " + toDisplayString(name), 9, _hoisted_31$2);
					}), 128))], 512), [[
						vModelSelect,
						_ctx.light.mode,
						void 0,
						{ number: true }
					]])
				]),
				createBaseVNode("form", {
					class: "command-field custom-light-field",
					onSubmit: _cache[25] || (_cache[25] = withModifiers(($event) => _ctx.send(`!RGB_CUSTOM ${_ctx.light.red} ${_ctx.light.green} ${_ctx.light.blue}`), ["prevent"]))
				}, [
					createBaseVNode("button", {
						class: "segment-label tone-blue",
						disabled: !_ctx.bench.ready.value
					}, [..._cache[54] || (_cache[54] = [createBaseVNode("b", null, "RGB", -1), createBaseVNode("span", null, "自定义颜色", -1)])], 8, _hoisted_32$2),
					(openBlock(), createElementBlock(Fragment, null, renderList([
						"red",
						"green",
						"blue"
					], (key, index) => {
						return createBaseVNode("label", { key }, [createBaseVNode("span", { class: normalizeClass(key) }, toDisplayString([
							"R",
							"G",
							"B"
						][index]), 3), withDirectives(createBaseVNode("input", {
							"onUpdate:modelValue": ($event) => _ctx.light[key] = $event,
							type: "number",
							min: "0",
							max: "255",
							step: "1",
							"aria-label": `灯光 ${key}`,
							required: ""
						}, null, 8, _hoisted_33$2), [[
							vModelText,
							_ctx.light[key],
							void 0,
							{ number: true }
						]])]);
					}), 64)),
					createBaseVNode("i", {
						class: "color-swatch",
						style: normalizeStyle({ background: `rgb(${_ctx.light.red},${_ctx.light.green},${_ctx.light.blue})` })
					}, null, 4)
				], 32),
				createBaseVNode("div", _hoisted_34$2, [createBaseVNode("button", {
					class: "segment-label tone-teal",
					disabled: !_ctx.bench.ready.value,
					onClick: _cache[26] || (_cache[26] = ($event) => _ctx.send(`#ONLINE ${_ctx.onlineNode}`))
				}, [..._cache[55] || (_cache[55] = [createBaseVNode("b", null, "ONLINE", -1), createBaseVNode("span", null, "查询节点状态", -1)])], 8, _hoisted_35$2), withDirectives(createBaseVNode("select", {
					"onUpdate:modelValue": _cache[27] || (_cache[27] = ($event) => _ctx.onlineNode = $event),
					"aria-label": "在线查询节点"
				}, [_cache[56] || (_cache[56] = createBaseVNode("option", { value: "all" }, "ALL", -1)), (openBlock(), createElementBlock(Fragment, null, renderList(7, (n) => {
					return createBaseVNode("option", {
						key: n,
						value: n
					}, "J" + toDisplayString(n), 9, _hoisted_36$2);
				}), 64))], 512), [[vModelSelect, _ctx.onlineNode]])])
			])
		]);
	}
	// \0plugin-vue:export-helper
	var _plugin_vue_export_helper_default = (sfc, props) => {
		const target = sfc.__vccOpts || sfc;
		for (const [key, val] of props) target[key] = val;
		return target;
	};
	// test/cs/source/Integrated/BasicSettings/BasicSettings.vue
	var BasicSettings_default = /*#__PURE__*/ _plugin_vue_export_helper_default(BasicSettings_js_vue_type_script_src_true_lang_default, [["render", render$6], ["__scopeId", "data-v-2a006401"]]);
	// test/cs/source/views/MotionControl/MotionControl.js
	var MotionControl_default$1 = /* @__PURE__ */ defineComponent({
		components: { Icon: _sfc_main },
		props: { bench: {
			type: Object,
			required: true
		} },
		setup(props) {
			const target = /* @__PURE__ */ reactive(newPoint());
			const hand = /* @__PURE__ */ ref(50);
			const step = /* @__PURE__ */ ref(1);
			const taskName = computed(() => taskNames[props.bench.state.task?.state] || "等待操作");
			function read() {
				if (props.bench.state.status.connected) target.joints_deg = [...props.bench.state.status.joints_deg];
			}
			function jog(axis, direction) {
				const value = Number(target.joints_deg[axis]) + direction * step.value;
				target.joints_deg[axis] = Math.max(jointLimits[axis][0], Math.min(jointLimits[axis][1], Number(value.toFixed(2))));
			}
			async function move(axis) {
				if (!await props.bench.confirm("确认关节运动", axis === void 0 ? "将按六轴目标值执行运动，请确认路径与运动区域安全。" : `将移动 J${axis + 1}，其余轴保持设备当前回读值，请确认运动区域安全。`)) return;
				return props.bench.perform(async () => {
					const status = await request("/status");
					const joints = axis === void 0 ? [...target.joints_deg] : [...status.joints_deg];
					if (axis !== void 0) joints[axis] = target.joints_deg[axis];
					return request("/motion", "POST", {
						...target,
						joints_deg: joints,
						hand_action: "none"
					});
				}, "运动任务已提交，以设备回读为准");
			}
			const format = (value) => props.bench.state.status.connected && Number.isFinite(value) ? value.toFixed(2) : "—";
			return {
				target,
				hand,
				step,
				jointLimits,
				home,
				taskName,
				read,
				jog,
				move,
				format
			};
		}
	});
	// test/cs/source/Integrated/MotionControl/MotionControl.js?vue&type=script&src=true&lang.js
	var MotionControl_js_vue_type_script_src_true_lang_default = {
		...MotionControl_default$1,
		setup(props) {
			return {
				...MotionControl_default$1.setup(props),
				commandMode: /* @__PURE__ */ ref(1),
				commands: [
					{
						title: "START",
						name: "启动机械臂",
						command: "!START",
						tone: "green"
					},
					{
						title: "CLOSE",
						name: "休息并失能",
						command: "!CLOSE",
						tone: "purple"
					},
					{
						title: "HOME",
						name: "工作姿态",
						command: "!HOME",
						tone: "blue"
					},
					{
						title: "RESET",
						name: "休息姿态",
						command: "!RESET",
						tone: "gray"
					},
					{
						title: "HD EN",
						name: "使能手爪",
						command: "!HD_EN",
						tone: "teal"
					},
					{
						title: "HD DIS",
						name: "失能手爪",
						command: "!HD_DIS",
						tone: "orange"
					}
				]
			};
		}
	};
	// test/cs/pages/MotionControl/page.html?vue&type=template&src=0f5c80ab&scoped=0f5c80ab&lang.js
	var _hoisted_1$5 = { class: "motion-layout" };
	var _hoisted_2$5 = {
		class: "motion-command-line",
		"aria-label": "设备操作"
	};
	var _hoisted_3$5 = ["disabled", "onClick"];
	var _hoisted_4$5 = { class: "command-field mode-field" };
	var _hoisted_5$4 = ["disabled"];
	var _hoisted_6$4 = {
		class: "hand-control-line",
		"aria-label": "手爪控制"
	};
	var _hoisted_7$4 = ["disabled"];
	var _hoisted_8$4 = ["disabled"];
	var _hoisted_9$4 = ["disabled"];
	var _hoisted_10$4 = { class: "unit-input" };
	var _hoisted_11$4 = ["title"];
	var _hoisted_12$3 = ["disabled"];
	var _hoisted_13$2 = {
		class: "joints-panel",
		"aria-label": "关节运动控制"
	};
	var _hoisted_14$2 = { class: "joint-rows" };
	var _hoisted_15$2 = ["onSubmit"];
	var _hoisted_16$2 = { class: "joint-name" };
	var _hoisted_17$2 = { class: "joint-slider" };
	var _hoisted_18$2 = [
		"onUpdate:modelValue",
		"min",
		"max",
		"aria-label"
	];
	var _hoisted_19$2 = { class: "unit-input" };
	var _hoisted_20$2 = [
		"onUpdate:modelValue",
		"min",
		"max",
		"aria-label"
	];
	var _hoisted_21$2 = ["disabled"];
	var _hoisted_22$2 = { class: "joint-footer" };
	var _hoisted_23$2 = ["disabled"];
	function render$5(_ctx, _cache, $props, $setup, $data, $options) {
		const _component_Icon = resolveComponent("Icon");
		return openBlock(), createElementBlock("div", _hoisted_1$5, [
			createBaseVNode("section", _hoisted_2$5, [(openBlock(true), createElementBlock(Fragment, null, renderList(_ctx.commands, (item) => {
				return openBlock(), createElementBlock("button", {
					key: item.command,
					class: normalizeClass(["quick", `tone-${item.tone}`]),
					disabled: !_ctx.bench.ready.value,
					onClick: ($event) => _ctx.bench.command(item.command)
				}, [createBaseVNode("b", null, toDisplayString(item.title), 1), createBaseVNode("span", null, toDisplayString(item.name), 1)], 10, _hoisted_3$5);
			}), 128)), createBaseVNode("div", _hoisted_4$5, [createBaseVNode("button", {
				class: "segment-label",
				disabled: !_ctx.bench.ready.value,
				onClick: _cache[0] || (_cache[0] = ($event) => _ctx.bench.command(`#CMDMODE ${_ctx.commandMode}`))
			}, [..._cache[10] || (_cache[10] = [createBaseVNode("b", null, "CMDMODE", -1), createBaseVNode("span", null, "命令模式", -1)])], 8, _hoisted_5$4), withDirectives(createBaseVNode("select", {
				"onUpdate:modelValue": _cache[1] || (_cache[1] = ($event) => _ctx.commandMode = $event),
				"aria-label": "命令模式"
			}, [..._cache[11] || (_cache[11] = [
				createBaseVNode("option", { value: 1 }, "1 · 顺序点位", -1),
				createBaseVNode("option", { value: 2 }, "2 · 可中断点位", -1),
				createBaseVNode("option", { value: 3 }, "3 · 连续轨迹", -1),
				createBaseVNode("option", { value: 4 }, "4 · 电机调参", -1)
			])], 512), [[
				vModelSelect,
				_ctx.commandMode,
				void 0,
				{ number: true }
			]])])]),
			createBaseVNode("section", _hoisted_6$4, [
				createBaseVNode("button", {
					class: "quick tone-teal",
					disabled: !_ctx.bench.ready.value,
					title: "张开手爪并建立本次连接的开度参考",
					onClick: _cache[2] || (_cache[2] = ($event) => _ctx.bench.command("!HD_O"))
				}, [..._cache[12] || (_cache[12] = [createBaseVNode("b", null, "HD O", -1), createBaseVNode("span", null, "张开手爪", -1)])], 8, _hoisted_7$4),
				createBaseVNode("button", {
					class: "quick tone-blue",
					disabled: !_ctx.bench.ready.value,
					onClick: _cache[3] || (_cache[3] = ($event) => _ctx.bench.command("!HD_C"))
				}, [..._cache[13] || (_cache[13] = [createBaseVNode("b", null, "HD C", -1), createBaseVNode("span", null, "闭合手爪", -1)])], 8, _hoisted_8$4),
				_cache[17] || (_cache[17] = createBaseVNode("span", { class: "line-separator" }, null, -1)),
				createBaseVNode("form", {
					class: "hand-setting-group",
					onSubmit: _cache[6] || (_cache[6] = withModifiers(($event) => _ctx.bench.command(`!HD_POS ${_ctx.hand}`), ["prevent"]))
				}, [
					createBaseVNode("button", {
						class: "quick hand-position-button",
						disabled: !_ctx.bench.ready.value
					}, [..._cache[14] || (_cache[14] = [createBaseVNode("b", null, "HD_POS", -1), createBaseVNode("span", null, "设置开度", -1)])], 8, _hoisted_9$4),
					createBaseVNode("label", _hoisted_10$4, [withDirectives(createBaseVNode("input", {
						"onUpdate:modelValue": _cache[4] || (_cache[4] = ($event) => _ctx.hand = $event),
						type: "number",
						min: "0",
						max: "100",
						step: "1",
						required: "",
						"aria-label": "手爪目标开度"
					}, null, 512), [[
						vModelText,
						_ctx.hand,
						void 0,
						{ number: true }
					]]), _cache[15] || (_cache[15] = createBaseVNode("span", null, "%", -1))]),
					withDirectives(createBaseVNode("input", {
						"onUpdate:modelValue": _cache[5] || (_cache[5] = ($event) => _ctx.hand = $event),
						type: "range",
						min: "0",
						max: "100",
						step: "1",
						"aria-label": "手爪开度滑条"
					}, null, 512), [[
						vModelText,
						_ctx.hand,
						void 0,
						{ number: true }
					]]),
					createBaseVNode("small", { title: `手爪原始角度 ${_ctx.format(_ctx.bench.state.status.hand_raw_deg)}°` }, "实际 " + toDisplayString(_ctx.format(_ctx.bench.state.status.hand_percent)) + "%", 9, _hoisted_11$4)
				], 32),
				createBaseVNode("button", {
					class: "button primary move-all",
					disabled: !_ctx.bench.canMove.value,
					onClick: _cache[7] || (_cache[7] = ($event) => _ctx.move())
				}, [createVNode(_component_Icon, { name: "play" }), _cache[16] || (_cache[16] = createTextVNode("执行全部关节", -1))], 8, _hoisted_12$3)
			]),
			createBaseVNode("section", _hoisted_13$2, [
				_cache[21] || (_cache[21] = createBaseVNode("div", { class: "joint-column-heading" }, [
					createBaseVNode("span", null, "关节 / 实际"),
					createBaseVNode("span", null, "目标角度调节"),
					createBaseVNode("span", null, "角度参数"),
					createBaseVNode("span", null, "执行")
				], -1)),
				createBaseVNode("div", _hoisted_14$2, [(openBlock(true), createElementBlock(Fragment, null, renderList(_ctx.jointLimits, (bounds, axis) => {
					return openBlock(), createElementBlock("form", {
						key: axis,
						class: "joint-row",
						onSubmit: withModifiers(($event) => _ctx.move(axis), ["prevent"])
					}, [
						createBaseVNode("div", _hoisted_16$2, [createBaseVNode("b", null, "J" + toDisplayString(axis + 1), 1), createBaseVNode("small", null, toDisplayString(_ctx.format(_ctx.bench.state.status.joints_deg?.[axis])) + "°", 1)]),
						createBaseVNode("div", _hoisted_17$2, [
							createBaseVNode("span", null, toDisplayString(bounds[0]) + "°", 1),
							withDirectives(createBaseVNode("input", {
								"onUpdate:modelValue": ($event) => _ctx.target.joints_deg[axis] = $event,
								type: "range",
								min: bounds[0],
								max: bounds[1],
								step: "0.1",
								"aria-label": `J${axis + 1} 目标滑条`
							}, null, 8, _hoisted_18$2), [[
								vModelText,
								_ctx.target.joints_deg[axis],
								void 0,
								{ number: true }
							]]),
							createBaseVNode("span", null, toDisplayString(bounds[1]) + "°", 1)
						]),
						createBaseVNode("label", _hoisted_19$2, [withDirectives(createBaseVNode("input", {
							"onUpdate:modelValue": ($event) => _ctx.target.joints_deg[axis] = $event,
							type: "number",
							min: bounds[0],
							max: bounds[1],
							step: "0.1",
							required: "",
							"aria-label": `J${axis + 1} 目标角度`
						}, null, 8, _hoisted_20$2), [[
							vModelText,
							_ctx.target.joints_deg[axis],
							void 0,
							{ number: true }
						]]), _cache[18] || (_cache[18] = createBaseVNode("span", null, "°", -1))]),
						createBaseVNode("button", {
							class: "button",
							disabled: !_ctx.bench.canMove.value
						}, [createVNode(_component_Icon, { name: "play" }), _cache[19] || (_cache[19] = createTextVNode("执行", -1))], 8, _hoisted_21$2)
					], 40, _hoisted_15$2);
				}), 128))]),
				createBaseVNode("div", _hoisted_22$2, [
					createBaseVNode("label", null, [_cache[20] || (_cache[20] = createTextVNode("运动速度", -1)), withDirectives(createBaseVNode("input", {
						"onUpdate:modelValue": _cache[8] || (_cache[8] = ($event) => _ctx.target.speed = $event),
						type: "number",
						min: "0.1",
						max: "100",
						step: "0.1",
						"aria-label": "运动速度"
					}, null, 512), [[
						vModelText,
						_ctx.target.speed,
						void 0,
						{ number: true }
					]])]),
					createBaseVNode("span", null, toDisplayString(_ctx.taskName), 1),
					createBaseVNode("button", {
						class: "button",
						disabled: !_ctx.bench.state.status.connected,
						onClick: _cache[9] || (_cache[9] = (...args) => _ctx.read && _ctx.read(...args))
					}, "同步当前位置", 8, _hoisted_23$2)
				])
			])
		]);
	}
	// test/cs/source/Integrated/MotionControl/MotionControl.vue
	var MotionControl_default = /*#__PURE__*/ _plugin_vue_export_helper_default(MotionControl_js_vue_type_script_src_true_lang_default, [["render", render$5], ["__scopeId", "data-v-0f5c80ab"]]);
	// test/cs/source/views/Teach/Teach.js
	var Teach_default$1 = /* @__PURE__ */ defineComponent({
		components: { Icon: _sfc_main },
		props: { bench: {
			type: Object,
			required: true
		} },
		setup(props) {
			const programs = /* @__PURE__ */ ref([]);
			const program = /* @__PURE__ */ reactive({
				id: null,
				name: "示教程序 01",
				note: "",
				points: [],
				revision: null
			});
			const dirty = /* @__PURE__ */ ref(false);
			const mode = /* @__PURE__ */ ref("edit");
			const includeHand = /* @__PURE__ */ ref(true);
			const selected = /* @__PURE__ */ ref(0);
			const options = /* @__PURE__ */ reactive({
				loops: 2,
				speed_scale: 1,
				start_index: 0
			});
			const currentPoint = computed(() => program.points[selected.value]);
			const progress = computed(() => {
				const controls = props.bench.controls.value;
				if (controls.emergency || controls.pending || controls.paused) return props.bench.robotName.value;
				return taskNames[props.bench.state.task?.state] || "等待执行";
			});
			const reload = async () => {
				programs.value = await request("/programs");
			};
			function apply(value) {
				Object.assign(program, value);
				selected.value = 0;
				options.start_index = 0;
				dirty.value = false;
			}
			async function create() {
				if (dirty.value && !await props.bench.confirm("新建程序", "当前修改尚未保存，确认新建程序？")) return;
				let count = programs.value.length + 1;
				while (programs.value.some((item) => item.name === `示教程序 ${String(count).padStart(2, "0")}`)) count += 1;
				apply({
					id: null,
					name: `示教程序 ${String(count).padStart(2, "0")}`,
					note: "",
					points: [],
					revision: null
				});
			}
			async function select(item) {
				if (dirty.value && !await props.bench.confirm("切换程序", "当前修改尚未保存，确认切换？")) return;
				return props.bench.perform(async () => apply(await request(`/programs/${item.id}`)), "程序已载入");
			}
			async function saveData() {
				const body = {
					name: program.name,
					note: program.note,
					points: program.points,
					expected_revision: program.revision
				};
				const result = await request(program.id ? `/programs/${program.id}` : "/programs", program.id ? "PUT" : "POST", body);
				const previous = selected.value;
				apply(result);
				selected.value = Math.min(previous, Math.max(0, program.points.length - 1));
				await reload();
				return result;
			}
			const save = () => props.bench.perform(saveData, "程序与点位已保存");
			function add() {
				if (program.points.length >= 1e3) return;
				program.points.push(newPoint());
				selected.value = program.points.length - 1;
				dirty.value = true;
			}
			function changeHand(point, value) {
				point.hand_action = value === "" ? "none" : "percent";
				point.hand_percent = value === "" ? 0 : Number(value);
				dirty.value = true;
			}
			const handValue = (point) => point.hand_action === "none" ? "" : point.hand_action === "open" ? 100 : point.hand_action === "close" ? 0 : point.hand_percent;
			const record = () => props.bench.perform(async () => {
				await saveData();
				apply(await request(`/programs/${program.id}/record?include_hand=${includeHand.value}`, "POST"));
				selected.value = program.points.length - 1;
				await reload();
			}, "采点已保存；手爪动作以该点记录为准");
			async function enter() {
				if (!await props.bench.confirm("进入实体示教", "请扶稳机械臂，进入后六轴将失能。保持姿态稳定后再采点。")) return;
				return props.bench.perform(() => request("/teach/mode", "POST", { enabled: true }), "已进入实体示教，停稳后记录点位");
			}
			async function finish() {
				if (!await props.bench.confirm("结束录入并休息", "已存点位会保留。请松手并清空运动区域，机械臂将退出示教、回 REST、闭合手爪并失能；这是独立收尾动作。")) return;
				return props.bench.perform(async () => {
					let saveError;
					try {
						await saveData();
					} catch (error) {
						saveError = error;
					}
					if (props.bench.state.status.teaching) await request("/teach/mode", "POST", { enabled: false });
					const result = await request("/device/command", "POST", {
						command: "!CLOSE",
						confirmed: true
					});
					if (saveError) throw new Error(`设备已完成休息指令，但程序未能保存：${saveError.message}。当前编辑内容仍保留，请修正后保存。`);
					return result;
				}, "录入结束，程序已保存；请以 REST 与失能回读为准");
			}
			async function run(point) {
				if (!await props.bench.confirm(point ? "单点回放" : "程序回放", "请确认已松手且运动区域安全。含手爪开度的程序需要先张开手爪建立参考；回放结束后可点击“结束并休息”。")) return;
				return props.bench.perform(async () => {
					if (point) return request("/motion", "POST", point);
					await saveData();
					return request(`/programs/${program.id}/run`, "POST", options);
				}, "回放任务已提交");
			}
			function exportProgram() {
				const blob = new Blob([JSON.stringify({
					name: program.name,
					note: program.note,
					points: program.points
				}, null, 2)], { type: "application/json;charset=utf-8" });
				const link = document.createElement("a");
				link.href = URL.createObjectURL(blob);
				link.download = `${program.name}.json`;
				link.click();
				URL.revokeObjectURL(link.href);
			}
			async function importProgram(event) {
				const file = event.target.files?.[0];
				if (!file) return;
				try {
					if (file.size > 2e6) throw new Error("程序文件不能超过 2 MB");
					const value = JSON.parse(await file.text());
					if (typeof value.name !== "string" || !Array.isArray(value.points)) throw new Error("请选择工作台导出的 JSON 程序");
					if (dirty.value && !await props.bench.confirm("导入程序", "当前修改尚未保存，确认载入程序？")) return;
					await props.bench.perform(async () => {
						apply(await request("/programs", "POST", {
							name: value.name,
							note: value.note || "",
							points: value.points
						}));
						await reload();
					}, "程序已导入并保存，尚未执行");
				} catch (error) {
					props.bench.state.error = error.message;
				} finally {
					event.target.value = "";
				}
			}
			onMounted(async () => {
				try {
					await reload();
					if (programs.value.length) apply(await request(`/programs/${programs.value[0].id}`));
				} catch (error) {
					props.bench.log(error.message, "error");
				}
			});
			return {
				programs,
				program,
				dirty,
				mode,
				includeHand,
				selected,
				options,
				currentPoint,
				progress,
				jointLimits,
				create,
				select,
				save,
				add,
				changeHand,
				handValue,
				record,
				enter,
				finish,
				run,
				exportProgram,
				importProgram
			};
		}
	});
	// test/cs/source/Integrated/Teach/Teach.js?vue&type=script&src=true&lang.js
	var Teach_js_vue_type_script_src_true_lang_default = {
		...Teach_default$1,
		setup(props) {
			const state = Teach_default$1.setup(props);
			function setDwell(point, value) {
				const seconds = Number(value);
				point.dwell_ms = Number.isFinite(seconds) && value !== "" ? Math.round(seconds * 1e3) : null;
				state.dirty.value = true;
			}
			return {
				...state,
				setDwell
			};
		}
	};
	// test/cs/pages/Teach/page.html?vue&type=template&src=48efa9b9&scoped=48efa9b9&lang.js
	var _hoisted_1$4 = { class: "teach-layout" };
	var _hoisted_2$4 = {
		class: "teach-toolbar",
		"aria-label": "示教方式与操作"
	};
	var _hoisted_3$4 = { class: "teach-actions" };
	var _hoisted_4$4 = ["disabled"];
	var _hoisted_5$3 = ["disabled"];
	var _hoisted_6$3 = ["disabled"];
	var _hoisted_7$3 = ["disabled"];
	var _hoisted_8$3 = ["disabled"];
	var _hoisted_9$3 = { class: "teach-mode" };
	var _hoisted_10$3 = { class: "program-workspace" };
	var _hoisted_11$3 = { class: "program-library" };
	var _hoisted_12$2 = { class: "program-list" };
	var _hoisted_13$1 = ["disabled", "onClick"];
	var _hoisted_14$1 = ["title"];
	var _hoisted_15$1 = {
		key: 0,
		class: "empty-library"
	};
	var _hoisted_16$1 = { class: "library-tools" };
	var _hoisted_17$1 = { title: "导入 JSON 程序" };
	var _hoisted_18$1 = { class: "program-editor" };
	var _hoisted_19$1 = { class: "program-heading" };
	var _hoisted_20$1 = ["disabled"];
	var _hoisted_21$1 = { class: "capture-options" };
	var _hoisted_22$1 = { key: 0 };
	var _hoisted_23$1 = ["disabled"];
	var _hoisted_24$1 = { class: "point-sheet" };
	var _hoisted_25$1 = {
		class: "point-table",
		"aria-label": "示教点位编辑"
	};
	var _hoisted_26$1 = ["onClick"];
	var _hoisted_27$1 = ["aria-label", "onClick"];
	var _hoisted_28$1 = [
		"onUpdate:modelValue",
		"min",
		"max",
		"aria-label",
		"disabled"
	];
	var _hoisted_29$1 = [
		"value",
		"aria-label",
		"disabled",
		"onInput"
	];
	var _hoisted_30$1 = [
		"value",
		"aria-label",
		"disabled",
		"onInput"
	];
	var _hoisted_31$1 = [
		"disabled",
		"aria-label",
		"onClick"
	];
	var _hoisted_32$1 = ["disabled"];
	var _hoisted_33$1 = ["disabled"];
	var _hoisted_34$1 = {
		key: 2,
		class: "editor-empty"
	};
	var _hoisted_35$1 = { class: "program-footer" };
	var _hoisted_36$1 = { key: 0 };
	var _hoisted_37$1 = ["value"];
	var _hoisted_38$1 = {
		class: "playback-bar",
		"aria-label": "程序回放"
	};
	var _hoisted_39$1 = ["disabled"];
	var _hoisted_40$1 = ["disabled"];
	var _hoisted_41$1 = ["disabled", "title"];
	var _hoisted_42 = ["disabled"];
	function render$4(_ctx, _cache, $props, $setup, $data, $options) {
		const _component_Icon = resolveComponent("Icon");
		return openBlock(), createElementBlock("div", _hoisted_1$4, [
			createBaseVNode("section", _hoisted_2$4, [createBaseVNode("div", _hoisted_3$4, [
				createBaseVNode("button", {
					class: "quick tone-green",
					disabled: !_ctx.bench.ready.value || _ctx.bench.state.status.teaching || _ctx.mode !== "drag",
					onClick: _cache[0] || (_cache[0] = (...args) => _ctx.enter && _ctx.enter(...args))
				}, [..._cache[23] || (_cache[23] = [createBaseVNode("b", null, "TEACH ON", -1), createBaseVNode("span", null, "进入示教", -1)])], 8, _hoisted_4$4),
				createBaseVNode("button", {
					class: normalizeClass(["quick mode-button", { active: _ctx.mode === "edit" }]),
					disabled: _ctx.bench.state.busy || _ctx.bench.state.status.teaching,
					onClick: _cache[1] || (_cache[1] = ($event) => _ctx.mode = "edit")
				}, [..._cache[24] || (_cache[24] = [createBaseVNode("b", null, "EDIT", -1), createBaseVNode("span", null, "编辑示教", -1)])], 10, _hoisted_5$3),
				createBaseVNode("button", {
					class: normalizeClass(["quick mode-button", { active: _ctx.mode === "drag" }]),
					disabled: _ctx.bench.state.busy,
					onClick: _cache[2] || (_cache[2] = ($event) => _ctx.mode = "drag")
				}, [..._cache[25] || (_cache[25] = [createBaseVNode("b", null, "DRAG", -1), createBaseVNode("span", null, "拖动示教", -1)])], 10, _hoisted_6$3),
				createBaseVNode("button", {
					class: "quick tone-blue",
					disabled: _ctx.bench.state.busy || _ctx.bench.state.status.teaching,
					onClick: _cache[3] || (_cache[3] = (...args) => _ctx.create && _ctx.create(...args))
				}, [..._cache[26] || (_cache[26] = [createBaseVNode("b", null, "NEW", -1), createBaseVNode("span", null, "新建程序", -1)])], 8, _hoisted_7$3),
				createBaseVNode("button", {
					class: "quick tone-gray",
					disabled: !_ctx.bench.ready.value,
					title: "保存点位、退出示教、回REST、闭合手爪并失能",
					onClick: _cache[4] || (_cache[4] = (...args) => _ctx.finish && _ctx.finish(...args))
				}, [..._cache[27] || (_cache[27] = [createBaseVNode("b", null, "TEACH OFF", -1), createBaseVNode("span", null, "退出并休息", -1)])], 8, _hoisted_8$3)
			]), createBaseVNode("div", _hoisted_9$3, [_cache[28] || (_cache[28] = createBaseVNode("i", { class: "state-dot" }, null, -1)), createBaseVNode("b", null, toDisplayString(_ctx.bench.state.status.teaching ? "拖动示教中" : _ctx.mode === "drag" ? "待进入示教" : "编辑示教"), 1)])]),
			createBaseVNode("section", _hoisted_10$3, [createBaseVNode("aside", _hoisted_11$3, [
				createBaseVNode("header", null, [
					createVNode(_component_Icon, { name: "teach" }),
					_cache[29] || (_cache[29] = createBaseVNode("b", null, "示教程序", -1)),
					createBaseVNode("span", null, toDisplayString(String(_ctx.programs.length).padStart(2, "0")), 1)
				]),
				createBaseVNode("div", _hoisted_12$2, [(openBlock(true), createElementBlock(Fragment, null, renderList(_ctx.programs, (item, index) => {
					return openBlock(), createElementBlock("button", {
						key: item.id,
						class: normalizeClass(["program-item", { selected: item.id === _ctx.program.id }]),
						disabled: _ctx.bench.state.busy || _ctx.bench.state.status.teaching,
						onClick: ($event) => _ctx.select(item)
					}, [
						createBaseVNode("small", null, toDisplayString(String(index + 1).padStart(2, "0")), 1),
						createBaseVNode("b", { title: item.name }, toDisplayString(item.name), 9, _hoisted_14$1),
						createVNode(_component_Icon, { name: "chevron" })
					], 10, _hoisted_13$1);
				}), 128)), !_ctx.programs.length ? (openBlock(), createElementBlock("div", _hoisted_15$1, [..._cache[30] || (_cache[30] = [
					createTextVNode("暂无已保存程序", -1),
					createBaseVNode("br", null, null, -1),
					createTextVNode("点击 NEW 新建", -1)
				])])) : createCommentVNode("v-if", true)]),
				createBaseVNode("div", _hoisted_16$1, [createBaseVNode("label", _hoisted_17$1, [_cache[31] || (_cache[31] = createTextVNode("导入", -1)), createBaseVNode("input", {
					type: "file",
					accept: ".json,application/json",
					"aria-label": "导入示教程序",
					onChange: _cache[5] || (_cache[5] = (...args) => _ctx.importProgram && _ctx.importProgram(...args))
				}, null, 32)]), createBaseVNode("button", { onClick: _cache[6] || (_cache[6] = (...args) => _ctx.exportProgram && _ctx.exportProgram(...args)) }, "导出")])
			]), createBaseVNode("div", _hoisted_18$1, [
				createBaseVNode("div", _hoisted_19$1, [
					createBaseVNode("label", null, [_cache[32] || (_cache[32] = createBaseVNode("span", null, "编辑程序名称", -1)), withDirectives(createBaseVNode("input", {
						"onUpdate:modelValue": _cache[7] || (_cache[7] = ($event) => _ctx.program.name = $event),
						maxlength: "100",
						"aria-label": "程序名称",
						onInput: _cache[8] || (_cache[8] = ($event) => _ctx.dirty = true)
					}, null, 544), [[vModelText, _ctx.program.name]])]),
					createBaseVNode("small", null, toDisplayString(_ctx.dirty ? "未保存" : _ctx.program.id ? "已保存" : "新程序"), 1),
					createBaseVNode("button", {
						class: "quick tone-blue",
						disabled: _ctx.bench.state.busy,
						onClick: _cache[9] || (_cache[9] = (...args) => _ctx.save && _ctx.save(...args))
					}, [..._cache[33] || (_cache[33] = [createBaseVNode("b", null, "SAVE", -1), createBaseVNode("span", null, "保存程序", -1)])], 8, _hoisted_20$1)
				]),
				createBaseVNode("div", _hoisted_21$1, [_ctx.mode === "drag" ? (openBlock(), createElementBlock("label", _hoisted_22$1, [withDirectives(createBaseVNode("input", {
					"onUpdate:modelValue": _cache[10] || (_cache[10] = ($event) => _ctx.includeHand = $event),
					type: "checkbox",
					disabled: _ctx.bench.state.busy,
					"aria-label": "同时采集手爪开度"
				}, null, 8, _hoisted_23$1), [[vModelCheckbox, _ctx.includeHand]]), _cache[34] || (_cache[34] = createTextVNode(" 同时采集手爪开度 ", -1))])) : createCommentVNode("v-if", true), createBaseVNode("span", null, toDisplayString(_ctx.mode === "drag" ? _ctx.includeHand ? "默认记录六轴与手爪开度；回放时开度未变不动作" : "仅记录六轴，未采手爪的点回放不发手爪动作" : "手爪留空不动作；填写0表示闭合目标；开度未变不重复动作"), 1)]),
				createBaseVNode("div", _hoisted_24$1, [
					createBaseVNode("table", _hoisted_25$1, [
						createBaseVNode("colgroup", null, [
							_cache[35] || (_cache[35] = createBaseVNode("col", { class: "index-col" }, null, -1)),
							(openBlock(), createElementBlock(Fragment, null, renderList(7, (n) => {
								return createBaseVNode("col", {
									key: n,
									class: "axis-col"
								});
							}), 64)),
							_cache[36] || (_cache[36] = createBaseVNode("col", { class: "dwell-col" }, null, -1)),
							_cache[37] || (_cache[37] = createBaseVNode("col", { class: "run-col" }, null, -1))
						]),
						createBaseVNode("thead", null, [createBaseVNode("tr", null, [
							_cache[39] || (_cache[39] = createBaseVNode("th", null, "序号", -1)),
							(openBlock(), createElementBlock(Fragment, null, renderList(6, (n) => {
								return createBaseVNode("th", { key: n }, [createTextVNode("J" + toDisplayString(n), 1), _cache[38] || (_cache[38] = createBaseVNode("small", null, "角度 °", -1))]);
							}), 64)),
							_cache[40] || (_cache[40] = createBaseVNode("th", null, [createTextVNode("J7"), createBaseVNode("small", null, "开度 %")], -1)),
							_cache[41] || (_cache[41] = createBaseVNode("th", null, [createTextVNode("停留时间"), createBaseVNode("small", null, "秒")], -1)),
							_cache[42] || (_cache[42] = createBaseVNode("th", null, "执行", -1))
						])]),
						createBaseVNode("tbody", null, [(openBlock(true), createElementBlock(Fragment, null, renderList(_ctx.program.points, (point, index) => {
							return openBlock(), createElementBlock("tr", {
								key: index,
								class: normalizeClass({ selected: _ctx.selected === index }),
								onClick: ($event) => _ctx.selected = index
							}, [
								createBaseVNode("td", null, [createBaseVNode("button", {
									class: "row-index",
									"aria-label": `选择点位${index + 1}`,
									onClick: ($event) => _ctx.selected = index
								}, toDisplayString(String(index + 1).padStart(2, "0")), 9, _hoisted_27$1)]),
								(openBlock(), createElementBlock(Fragment, null, renderList(6, (n) => {
									return createBaseVNode("td", { key: n }, [withDirectives(createBaseVNode("input", {
										"onUpdate:modelValue": ($event) => point.joints_deg[n - 1] = $event,
										type: "number",
										min: _ctx.jointLimits[n - 1][0],
										max: _ctx.jointLimits[n - 1][1],
										step: "0.1",
										"aria-label": `第${index + 1}点 J${n}`,
										disabled: _ctx.mode === "drag" || _ctx.bench.state.busy,
										onInput: _cache[11] || (_cache[11] = ($event) => _ctx.dirty = true)
									}, null, 40, _hoisted_28$1), [[
										vModelText,
										point.joints_deg[n - 1],
										void 0,
										{ number: true }
									]])]);
								}), 64)),
								createBaseVNode("td", null, [createBaseVNode("input", {
									value: _ctx.handValue(point),
									type: "number",
									min: "0",
									max: "100",
									step: "0.1",
									placeholder: "—",
									"aria-label": `第${index + 1}点手爪开度`,
									disabled: _ctx.mode === "drag" || _ctx.bench.state.busy,
									onInput: ($event) => _ctx.changeHand(point, $event.target.value)
								}, null, 40, _hoisted_29$1)]),
								createBaseVNode("td", null, [createBaseVNode("input", {
									value: point.dwell_ms / 1e3,
									type: "number",
									min: "0",
									max: "3600",
									step: "0.1",
									"aria-label": `第${index + 1}点停留秒数`,
									disabled: _ctx.bench.state.busy,
									onInput: ($event) => _ctx.setDwell(point, $event.target.value)
								}, null, 40, _hoisted_30$1)]),
								createBaseVNode("td", null, [createBaseVNode("button", {
									class: "button point-go",
									disabled: !_ctx.bench.canMove.value,
									"aria-label": `执行第${index + 1}点`,
									onClick: ($event) => _ctx.run(point)
								}, [createVNode(_component_Icon, { name: "play" }), _cache[43] || (_cache[43] = createTextVNode("执行", -1))], 8, _hoisted_31$1)])
							], 10, _hoisted_26$1);
						}), 128))])
					]),
					_ctx.mode === "edit" ? (openBlock(), createElementBlock("button", {
						key: 0,
						class: "add-point",
						disabled: _ctx.bench.state.busy,
						onClick: _cache[12] || (_cache[12] = (...args) => _ctx.add && _ctx.add(...args))
					}, [createVNode(_component_Icon, { name: "plus" }), _cache[44] || (_cache[44] = createTextVNode("添加示教点", -1))], 8, _hoisted_32$1)) : (openBlock(), createElementBlock("button", {
						key: 1,
						class: "add-point",
						disabled: !_ctx.bench.ready.value || !_ctx.bench.state.status.teaching,
						onClick: _cache[13] || (_cache[13] = (...args) => _ctx.record && _ctx.record(...args))
					}, [createVNode(_component_Icon, { name: "point" }), _cache[45] || (_cache[45] = createTextVNode("记录当前位置", -1))], 8, _hoisted_33$1)),
					!_ctx.program.points.length ? (openBlock(), createElementBlock("div", _hoisted_34$1, toDisplayString(_ctx.mode === "drag" ? "扶稳机械臂 → 进入示教 → 停稳后记录" : "按行编排动作，直接修改对应参数"), 1)) : createCommentVNode("v-if", true)
				]),
				createBaseVNode("div", _hoisted_35$1, [
					createBaseVNode("span", null, [createBaseVNode("b", null, toDisplayString(_ctx.program.points.length), 1), _cache[46] || (_cache[46] = createTextVNode(" 个点位", -1))]),
					createBaseVNode("label", null, [
						_cache[47] || (_cache[47] = createTextVNode("循环", -1)),
						withDirectives(createBaseVNode("input", {
							"onUpdate:modelValue": _cache[14] || (_cache[14] = ($event) => _ctx.options.loops = $event),
							type: "number",
							min: "1",
							max: "999",
							"aria-label": "回放循环次数"
						}, null, 512), [[
							vModelText,
							_ctx.options.loops,
							void 0,
							{ number: true }
						]]),
						_cache[48] || (_cache[48] = createTextVNode("次", -1))
					]),
					_ctx.currentPoint ? (openBlock(), createElementBlock("label", _hoisted_36$1, [_cache[49] || (_cache[49] = createTextVNode("速度", -1)), withDirectives(createBaseVNode("input", {
						"onUpdate:modelValue": _cache[15] || (_cache[15] = ($event) => _ctx.currentPoint.speed = $event),
						type: "number",
						min: "0.1",
						max: "100",
						step: "0.1",
						"aria-label": "选中点位速度",
						onInput: _cache[16] || (_cache[16] = ($event) => _ctx.dirty = true)
					}, null, 544), [[
						vModelText,
						_ctx.currentPoint.speed,
						void 0,
						{ number: true }
					]])])) : createCommentVNode("v-if", true),
					createBaseVNode("label", null, [
						_cache[50] || (_cache[50] = createTextVNode("倍率", -1)),
						withDirectives(createBaseVNode("input", {
							"onUpdate:modelValue": _cache[17] || (_cache[17] = ($event) => _ctx.options.speed_scale = $event),
							type: "number",
							min: "0.1",
							max: "3",
							step: "0.1",
							"aria-label": "回放速度倍率"
						}, null, 512), [[
							vModelText,
							_ctx.options.speed_scale,
							void 0,
							{ number: true }
						]]),
						_cache[51] || (_cache[51] = createTextVNode("×", -1))
					]),
					createBaseVNode("label", null, [_cache[52] || (_cache[52] = createTextVNode("起点", -1)), withDirectives(createBaseVNode("select", {
						"onUpdate:modelValue": _cache[18] || (_cache[18] = ($event) => _ctx.options.start_index = $event),
						"aria-label": "回放起点"
					}, [(openBlock(true), createElementBlock(Fragment, null, renderList(_ctx.program.points, (_, index) => {
						return openBlock(), createElementBlock("option", {
							key: index,
							value: index
						}, toDisplayString(index + 1), 9, _hoisted_37$1);
					}), 128))], 512), [[
						vModelSelect,
						_ctx.options.start_index,
						void 0,
						{ number: true }
					]])])
				])
			])]),
			createBaseVNode("section", _hoisted_38$1, [createBaseVNode("span", null, [
				_cache[53] || (_cache[53] = createBaseVNode("i", { class: "state-dot" }, null, -1)),
				createBaseVNode("b", null, toDisplayString(_ctx.progress), 1),
				createBaseVNode("small", null, toDisplayString(_ctx.program.points.length) + " 个点位 · " + toDisplayString(_ctx.options.loops) + " 轮", 1)
			]), createBaseVNode("div", null, [
				createBaseVNode("button", {
					class: "quick tone-green",
					disabled: !_ctx.bench.canMove.value || !_ctx.program.points.length,
					onClick: _cache[19] || (_cache[19] = ($event) => _ctx.run())
				}, [..._cache[54] || (_cache[54] = [createBaseVNode("b", null, "RUN", -1), createBaseVNode("span", null, "运行程序", -1)])], 8, _hoisted_39$1),
				createBaseVNode("button", {
					class: "quick tone-orange",
					disabled: !_ctx.bench.controls.value.canPause || _ctx.bench.controlBusy.value,
					onClick: _cache[20] || (_cache[20] = ($event) => _ctx.bench.control("pause"))
				}, [..._cache[55] || (_cache[55] = [createBaseVNode("b", null, "PAUSE", -1), createBaseVNode("span", null, "暂停", -1)])], 8, _hoisted_40$1),
				createBaseVNode("button", {
					class: "quick tone-teal",
					disabled: !_ctx.bench.controls.value.canResume || _ctx.bench.controlBusy.value,
					title: _ctx.bench.controls.value.resumeTitle,
					onClick: _cache[21] || (_cache[21] = ($event) => _ctx.bench.control("resume"))
				}, [_cache[56] || (_cache[56] = createBaseVNode("b", null, "RESUME", -1)), createBaseVNode("span", null, toDisplayString(_ctx.bench.controls.value.resumeLabel), 1)], 8, _hoisted_41$1),
				createBaseVNode("button", {
					class: "quick tone-red",
					disabled: !_ctx.bench.controls.value.canStop,
					onClick: _cache[22] || (_cache[22] = ($event) => _ctx.bench.control("stop"))
				}, [_cache[57] || (_cache[57] = createBaseVNode("b", null, "E-STOP", -1)), createBaseVNode("span", null, toDisplayString(_ctx.bench.state.status.simulation ? "停止模拟" : "软件急停"), 1)], 8, _hoisted_42)
			])])
		]);
	}
	// test/cs/source/Integrated/Teach/Teach.vue
	var Teach_default = /*#__PURE__*/ _plugin_vue_export_helper_default(Teach_js_vue_type_script_src_true_lang_default, [["render", render$4], ["__scopeId", "data-v-48efa9b9"]]);
	// test/cs/source/Integrated/DeviceDiagnostics/DeviceDiagnostics.js?vue&type=script&src=true&lang.js
	var DeviceDiagnostics_js_vue_type_script_src_true_lang_default = /* @__PURE__ */ defineComponent({
		components: { Icon: _sfc_main },
		props: { bench: {
			type: Object,
			required: true
		} },
		setup(props) {
			const status = computed(() => props.bench.state.status);
			return {
				status,
				fault: computed(() => activeFault(status.value)),
				nodes: computed(() => nodeStates(status.value)),
				operation: computed(() => status.value.operation)
			};
		}
	});
	// test/cs/pages/DeviceDiagnostics/page.html?vue&type=template&src=54fe6f52&scoped=54fe6f52&lang.js
	var _hoisted_1$3 = {
		class: "device-diagnostics",
		"aria-label": "设备诊断"
	};
	var _hoisted_2$3 = ["role"];
	var _hoisted_3$3 = {
		tabindex: "0",
		"aria-label": "提示详情"
	};
	var _hoisted_4$3 = { class: "diagnostic-overview" };
	var _hoisted_5$2 = { class: "diagnostic-label" };
	var _hoisted_6$2 = {
		class: "node-indicators",
		"aria-label": "节点在线状态"
	};
	var _hoisted_7$2 = ["title"];
	var _hoisted_8$2 = {
		key: 1,
		class: "diagnostic-alarm",
		role: "alert"
	};
	var _hoisted_9$2 = { key: 0 };
	var _hoisted_10$2 = {
		key: 2,
		class: "diagnostic-operation",
		role: "status"
	};
	var _hoisted_11$2 = {
		key: 3,
		class: "diagnostic-operation",
		role: "status"
	};
	function render$3(_ctx, _cache, $props, $setup, $data, $options) {
		const _component_Icon = resolveComponent("Icon");
		return openBlock(), createElementBlock("section", _hoisted_1$3, [
			_ctx.bench.state.error || _ctx.bench.state.notice ? (openBlock(), createElementBlock("div", {
				key: 0,
				class: normalizeClass(["feedback-toast", { error: _ctx.bench.state.error }]),
				role: _ctx.bench.state.error ? "alert" : "status"
			}, [
				createVNode(_component_Icon, { name: _ctx.bench.state.error ? "close" : "info" }, null, 8, ["name"]),
				createBaseVNode("span", _hoisted_3$3, toDisplayString(_ctx.bench.state.error || _ctx.bench.state.notice), 1),
				createBaseVNode("button", {
					type: "button",
					"aria-label": "关闭提示",
					onClick: _cache[0] || (_cache[0] = ($event) => {
						_ctx.bench.state.error = "";
						_ctx.bench.state.notice = "";
					})
				}, "×")
			], 10, _hoisted_2$3)) : createCommentVNode("v-if", true),
			createBaseVNode("div", _hoisted_4$3, [createBaseVNode("span", _hoisted_5$2, [createVNode(_component_Icon, { name: "point" }), _cache[1] || (_cache[1] = createTextVNode("七节点状态", -1))]), createBaseVNode("div", _hoisted_6$2, [(openBlock(true), createElementBlock(Fragment, null, renderList(_ctx.nodes, (node) => {
				return openBlock(), createElementBlock("span", {
					key: node.id,
					class: normalizeClass(["node-indicator", node.state]),
					title: node.title
				}, [
					_cache[2] || (_cache[2] = createBaseVNode("i", null, null, -1)),
					createTextVNode("J" + toDisplayString(node.id), 1),
					createBaseVNode("small", null, toDisplayString(node.label), 1)
				], 10, _hoisted_7$2);
			}), 128))])]),
			_ctx.fault && _ctx.fault.key !== "stale" ? (openBlock(), createElementBlock("div", _hoisted_8$2, [
				createVNode(_component_Icon, { name: "close" }),
				createBaseVNode("div", null, [createBaseVNode("b", null, toDisplayString(_ctx.fault.title), 1), createBaseVNode("span", null, toDisplayString(_ctx.fault.detail), 1)]),
				_ctx.status.fault_detail?.age_ms ? (openBlock(), createElementBlock("small", _hoisted_9$2, "故障反馈年龄 " + toDisplayString(_ctx.status.fault_detail.age_ms) + " ms", 1)) : createCommentVNode("v-if", true)
			])) : createCommentVNode("v-if", true),
			_ctx.operation?.state === "waiting" ? (openBlock(), createElementBlock("div", _hoisted_10$2, [
				createVNode(_component_Icon, { name: "clock" }),
				createBaseVNode("span", null, [_cache[3] || (_cache[3] = createTextVNode("等待设备终态 ", -1)), createBaseVNode("code", null, toDisplayString(_ctx.operation.command), 1)]),
				createBaseVNode("b", null, toDisplayString(Number(_ctx.operation.elapsed_s || 0).toFixed(1)) + " 秒", 1),
				_cache[4] || (_cache[4] = createBaseVNode("small", null, "以设备反馈为准", -1))
			])) : createCommentVNode("v-if", true),
			_ctx.bench.controls.value.pending || _ctx.bench.controls.value.paused ? (openBlock(), createElementBlock("div", _hoisted_11$2, [
				createVNode(_component_Icon, { name: "clock" }),
				createBaseVNode("b", null, toDisplayString(_ctx.bench.robotName.value), 1),
				createBaseVNode("span", null, toDisplayString(_ctx.bench.controls.value.pending ? "等待设备确认已暂停，暂不可继续运行" : "继续运行需单独确认，当前不是急停状态"), 1)
			])) : createCommentVNode("v-if", true)
		]);
	}
	// test/cs/source/Integrated/DeviceDiagnostics/DeviceDiagnostics.vue
	var DeviceDiagnostics_default = /*#__PURE__*/ _plugin_vue_export_helper_default(DeviceDiagnostics_js_vue_type_script_src_true_lang_default, [["render", render$3], ["__scopeId", "data-v-54fe6f52"]]);
	// test/cs/source/Integrated/BaudRate/BaudRate.js?vue&type=script&src=true&lang.js
	var BaudRate_js_vue_type_script_src_true_lang_default = /* @__PURE__ */ defineComponent({
		props: {
			modelValue: {
				type: [Number, String],
				default: 115200
			},
			disabled: {
				type: Boolean,
				default: false
			}
		},
		emits: ["update:modelValue"],
		setup(props, { emit }) {
			const rates = [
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
			const root = /* @__PURE__ */ ref(null);
			const input = /* @__PURE__ */ ref(null);
			const expanded = /* @__PURE__ */ ref(false);
			const highlighted = /* @__PURE__ */ ref(0);
			function closeOutside(event) {
				if (!root.value?.contains(event.target)) expanded.value = false;
			}
			async function reveal() {
				if (props.disabled) return;
				expanded.value = true;
				highlighted.value = Math.max(0, rates.indexOf(Number(props.modelValue)));
				await nextTick();
				root.value?.querySelector("[data-highlighted=\"true\"]")?.scrollIntoView({ block: "nearest" });
			}
			function toggle() {
				if (expanded.value) expanded.value = false;
				else reveal();
				input.value?.focus();
			}
			function select(rate) {
				emit("update:modelValue", rate);
				expanded.value = false;
				input.value?.focus();
			}
			async function move(step) {
				if (!expanded.value) return reveal();
				highlighted.value = (highlighted.value + step + rates.length) % rates.length;
				await nextTick();
				root.value?.querySelector("[data-highlighted=\"true\"]")?.scrollIntoView({ block: "nearest" });
			}
			function confirmSelection() {
				if (expanded.value) select(rates[highlighted.value]);
			}
			function update(event) {
				emit("update:modelValue", event.target.value);
				expanded.value = false;
			}
			function leave(event) {
				if (!root.value?.contains(event.relatedTarget)) expanded.value = false;
			}
			watch(() => props.disabled, (value) => {
				if (value) expanded.value = false;
			});
			onMounted(() => document.addEventListener("pointerdown", closeOutside));
			onBeforeUnmount(() => document.removeEventListener("pointerdown", closeOutside));
			return {
				rates,
				root,
				input,
				expanded,
				highlighted,
				toggle,
				select,
				move,
				confirmSelection,
				update,
				leave
			};
		}
	});
	// test/cs/pages/BaudRate/page.html?vue&type=template&src=true&lang.js
	var _hoisted_1$2 = [
		"value",
		"disabled",
		"aria-expanded",
		"aria-activedescendant"
	];
	var _hoisted_2$2 = ["aria-expanded", "disabled"];
	var _hoisted_3$2 = {
		key: 0,
		id: "integrated-baud-options",
		class: "baud-options",
		role: "listbox",
		"aria-label": "常用波特率"
	};
	var _hoisted_4$2 = [
		"id",
		"aria-selected",
		"data-highlighted",
		"onMouseenter",
		"onClick"
	];
	function render$2(_ctx, _cache, $props, $setup, $data, $options) {
		return openBlock(), createElementBlock("div", {
			ref: "root",
			class: "baud-picker",
			onFocusout: _cache[8] || (_cache[8] = (...args) => _ctx.leave && _ctx.leave(...args))
		}, [
			createBaseVNode("input", {
				id: "integrated-baud",
				ref: "input",
				value: _ctx.modelValue,
				disabled: _ctx.disabled,
				type: "text",
				inputmode: "numeric",
				autocomplete: "off",
				role: "combobox",
				"aria-label": "波特率",
				"aria-autocomplete": "none",
				"aria-controls": "integrated-baud-options",
				"aria-expanded": _ctx.expanded,
				"aria-activedescendant": _ctx.expanded ? `baud-option-${_ctx.highlighted}` : void 0,
				title: "选择常用波特率，或直接输入正整数",
				onInput: _cache[0] || (_cache[0] = (...args) => _ctx.update && _ctx.update(...args)),
				onKeydown: [
					_cache[1] || (_cache[1] = withKeys(withModifiers(($event) => _ctx.move(1), ["prevent"]), ["down"])),
					_cache[2] || (_cache[2] = withKeys(withModifiers(($event) => _ctx.move(-1), ["prevent"]), ["up"])),
					_cache[3] || (_cache[3] = withKeys(withModifiers((...args) => _ctx.confirmSelection && _ctx.confirmSelection(...args), ["prevent"]), ["enter"])),
					_cache[4] || (_cache[4] = withKeys(withModifiers(($event) => _ctx.expanded = false, ["prevent"]), ["esc"]))
				]
			}, null, 40, _hoisted_1$2),
			createBaseVNode("button", {
				class: "baud-toggle",
				type: "button",
				"aria-label": "选择常用波特率",
				"aria-controls": "integrated-baud-options",
				"aria-expanded": _ctx.expanded,
				disabled: _ctx.disabled,
				title: "展开常用波特率",
				onMousedown: _cache[5] || (_cache[5] = withModifiers(() => {}, ["prevent"])),
				onClick: _cache[6] || (_cache[6] = (...args) => _ctx.toggle && _ctx.toggle(...args))
			}, [..._cache[9] || (_cache[9] = [createBaseVNode("svg", {
				viewBox: "0 0 16 16",
				"aria-hidden": "true"
			}, [createBaseVNode("path", { d: "m4 6 4 4 4-4" })], -1)])], 40, _hoisted_2$2),
			_ctx.expanded ? (openBlock(), createElementBlock("ul", _hoisted_3$2, [(openBlock(true), createElementBlock(Fragment, null, renderList(_ctx.rates, (rate, index) => {
				return openBlock(), createElementBlock("li", {
					id: `baud-option-${index}`,
					key: rate,
					role: "option",
					"aria-selected": Number(_ctx.modelValue) === rate,
					"data-highlighted": _ctx.highlighted === index,
					onMousedown: _cache[7] || (_cache[7] = withModifiers(() => {}, ["prevent"])),
					onMouseenter: ($event) => _ctx.highlighted = index,
					onClick: ($event) => _ctx.select(rate)
				}, toDisplayString(rate), 41, _hoisted_4$2);
			}), 128))])) : createCommentVNode("v-if", true)
		], 544);
	}
	// test/cs/source/Integrated/BaudRate/BaudRate.vue
	var BaudRate_default = /*#__PURE__*/ _plugin_vue_export_helper_default(BaudRate_js_vue_type_script_src_true_lang_default, [["render", render$2]]);
	// test/cs/source/terminalCommands.mjs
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
	function terminalDisplay(row) {
		const markers = {
			tx: ">>>",
			rx: "<<<",
			error: "!!!",
			system: "·"
		};
		const match = (row.direction === "tx" ? /^T:(\d+) / : row.direction === "rx" ? /^R:(\d+) / : null)?.exec(row.text);
		const text = match && String(row.transactionId) === match[1] ? row.text.slice(match[0].length) : row.text;
		return {
			...row,
			marker: markers[row.direction] || "·",
			displayText: text,
			error: row.direction === "error" || row.direction === "rx" && /\bError:/.test(text)
		};
	}
	// test/cs/source/Integrated/Integrated.js
	var Integrated_default = /* @__PURE__ */ defineComponent({
		components: {
			Icon: _sfc_main,
			BasicSettings: BasicSettings_default,
			MotionControl: MotionControl_default,
			Teach: Teach_default,
			DeviceDiagnostics: DeviceDiagnostics_default,
			BaudRate: BaudRate_default
		},
		props: {
			edition: {
				type: String,
				default: "local"
			},
			version: {
				type: String,
				required: true
			}
		},
		setup(props) {
			const bench = useWorkbench(props.edition);
			const pages = [
				{
					key: "settings",
					name: "基础控制",
					component: "BasicSettings",
					icon: "sliders"
				},
				{
					key: "motion",
					name: "运动控制",
					component: "MotionControl",
					icon: "motion"
				},
				{
					key: "teach",
					name: "示教控制",
					component: "Teach",
					icon: "teach"
				}
			];
			const page = /* @__PURE__ */ ref("settings");
			const current = computed(() => pages.find((item) => item.key === page.value));
			const input = /* @__PURE__ */ ref("");
			const terminal = /* @__PURE__ */ ref(null);
			const filter = /* @__PURE__ */ ref("all");
			const followOutput = /* @__PURE__ */ ref(true);
			const suggestions = /* @__PURE__ */ ref([]);
			const history = [];
			let historyIndex = 0;
			const lines = computed(() => bench.state.logs.map(terminalDisplay).filter((item) => filter.value === "all" || (filter.value === "error" ? item.error : item.direction === filter.value)));
			watch(() => bench.state.logs.at(-1)?.id, async () => {
				await nextTick();
				if (followOutput.value) terminal.value?.scrollTo({ top: terminal.value.scrollHeight });
			});
			function submit() {
				const value = input.value.trim();
				if (!value) return;
				suggestions.value = [];
				history.push(value);
				historyIndex = history.length;
				input.value = "";
				bench.command(value);
			}
			function recall(step) {
				suggestions.value = [];
				historyIndex = Math.max(0, Math.min(history.length, historyIndex + step));
				input.value = history[historyIndex] || "";
			}
			function complete() {
				const result = completeCommand(input.value, bench.state.commands);
				input.value = result.value;
				suggestions.value = result.matches.length > 1 ? result.matches : [];
			}
			function trackScroll() {
				const view = terminal.value;
				if (view) followOutput.value = view.scrollHeight - view.scrollTop - view.clientHeight < 24;
			}
			async function toggleFollow() {
				followOutput.value = !followOutput.value;
				await nextTick();
				if (followOutput.value) terminal.value?.scrollTo({ top: terminal.value.scrollHeight });
			}
			function choose(item) {
				input.value = item.example;
				suggestions.value = [];
			}
			return {
				bench,
				state: bench.state,
				connection: bench.connection,
				pages,
				page,
				current,
				input,
				terminal,
				filter,
				lines,
				submit,
				recall,
				followOutput,
				suggestions,
				complete,
				trackScroll,
				toggleFollow,
				choose
			};
		}
	});
	// test/split-layout/src/MonitorPanel/MonitorPanel.js?vue&type=script&src=true&lang.js
	var MonitorPanel_js_vue_type_script_src_true_lang_default = {
		props: { bench: {
			type: Object,
			required: true
		} },
		setup(props) {
			const status = computed(() => props.bench.state.status);
			const task = computed(() => props.bench.state.task);
			return {
				status,
				joints: computed(() => Array.from({ length: 6 }, (_, index) => ({
					name: `J${index + 1}`,
					value: Number.isFinite(status.value.joints_deg?.[index]) ? `${status.value.joints_deg[index].toFixed(1)}°` : "—"
				}))),
				hand: computed(() => Number.isFinite(status.value.hand_percent) ? `${status.value.hand_percent.toFixed(0)}%` : "—"),
				progress: computed(() => {
					const completed = task.value?.completed_points || 0;
					const total = task.value?.total_points || 0;
					return {
						completed,
						total,
						percent: total ? Math.min(100, completed / total * 100) : 0
					};
				}),
				stateName: computed(() => ({
					NORMAL: status.value.enabled ? "示例已使能" : "示例已失能",
					PAUSED: "示例已暂停",
					EMERGENCY_STOP: "示例急停锁定"
				})[status.value.state] || "等待示例状态"),
				points: computed(() => {
					const angles = status.value.joints_deg || [
						0,
						0,
						90,
						0,
						0,
						0
					];
					const shoulder = ((angles[1] || 0) - 65) * Math.PI / 180;
					const elbow = shoulder + ((angles[2] || 90) - 90) * Math.PI / 180;
					const first = {
						x: 72,
						y: 203
					};
					const second = {
						x: first.x + 84 * Math.cos(shoulder),
						y: first.y + 84 * Math.sin(shoulder)
					};
					const third = {
						x: second.x + 69 * Math.cos(elbow),
						y: second.y + 69 * Math.sin(elbow)
					};
					const tip = {
						x: third.x + 34,
						y: third.y + 8
					};
					return {
						line: [
							first,
							second,
							third,
							tip
						].map((point) => `${point.x},${point.y}`).join(" "),
						joints: [
							first,
							second,
							third
						],
						tip
					};
				})
			};
		}
	};
	// test/split-layout/src/MonitorPanel/page.html?vue&type=template&src=true&lang.js
	var _hoisted_1$1 = {
		class: "monitor-panel",
		"aria-label": "共享监控区"
	};
	var _hoisted_2$1 = { class: "monitor-state" };
	var _hoisted_3$1 = { class: "monitor-figure" };
	var _hoisted_4$1 = {
		viewBox: "0 0 300 250",
		role: "img",
		"aria-label": "机械臂二维姿态示意"
	};
	var _hoisted_5$1 = ["points"];
	var _hoisted_6$1 = ["points"];
	var _hoisted_7$1 = ["cx", "cy"];
	var _hoisted_8$1 = ["transform"];
	var _hoisted_9$1 = { class: "monitor-joints" };
	var _hoisted_10$1 = { class: "monitor-hand" };
	var _hoisted_11$1 = {
		class: "monitor-task",
		"aria-label": "示例任务进度"
	};
	var _hoisted_12$1 = ["value"];
	function render$1(_ctx, _cache, $props, $setup, $data, $options) {
		return openBlock(), createElementBlock("aside", _hoisted_1$1, [
			_cache[7] || (_cache[7] = createBaseVNode("header", { class: "monitor-heading" }, [createBaseVNode("div", null, [createBaseVNode("span", { class: "monitor-eyebrow" }, "工作台监控"), createBaseVNode("h2", null, "机械臂状态")]), createBaseVNode("span", { class: "monitor-badge" }, "离线示例")], -1)),
			createBaseVNode("div", _hoisted_2$1, [
				_cache[0] || (_cache[0] = createBaseVNode("i", null, null, -1)),
				createTextVNode(toDisplayString(_ctx.stateName), 1),
				_cache[1] || (_cache[1] = createBaseVNode("span", null, "J1—J7", -1))
			]),
			createBaseVNode("div", _hoisted_3$1, [(openBlock(), createElementBlock("svg", _hoisted_4$1, [
				_cache[3] || (_cache[3] = createStaticVNode("<defs><pattern id=\"preview-grid\" width=\"24\" height=\"24\" patternUnits=\"userSpaceOnUse\"><path d=\"M 24 0 L 0 0 0 24\" fill=\"none\" stroke=\"#dbe7f0\" stroke-width=\"0.6\"></path></pattern></defs><rect x=\"0\" y=\"0\" width=\"300\" height=\"250\" fill=\"url(#preview-grid)\"></rect><ellipse cx=\"126\" cy=\"223\" rx=\"92\" ry=\"12\" fill=\"#d5e3ee\" opacity=\"0.55\"></ellipse><path d=\"M28 224 H275 M72 224 V28\" fill=\"none\" stroke=\"#a6bfce\" stroke-width=\"1\" stroke-dasharray=\"3 4\"></path><text x=\"273\" y=\"238\">X</text><text x=\"59\" y=\"28\">Z</text><rect x=\"46\" y=\"206\" width=\"53\" height=\"16\" rx=\"4\" fill=\"#617d93\"></rect>", 7)),
				createBaseVNode("polyline", {
					points: _ctx.points.line,
					class: "arm-outline"
				}, null, 8, _hoisted_5$1),
				createBaseVNode("polyline", {
					points: _ctx.points.line,
					class: "arm-body"
				}, null, 8, _hoisted_6$1),
				(openBlock(true), createElementBlock(Fragment, null, renderList(_ctx.points.joints, (point, index) => {
					return openBlock(), createElementBlock("circle", {
						key: index,
						cx: point.x,
						cy: point.y,
						r: "9",
						fill: "#eaf4fc",
						stroke: "#4a8abc",
						"stroke-width": "3"
					}, null, 8, _hoisted_7$1);
				}), 128)),
				createBaseVNode("g", { transform: `translate(${_ctx.points.tip.x}, ${_ctx.points.tip.y})` }, [..._cache[2] || (_cache[2] = [createBaseVNode("rect", {
					x: "-5",
					y: "-8",
					width: "17",
					height: "17",
					rx: "3",
					fill: "#547f9e"
				}, null, -1), createBaseVNode("path", {
					d: "M12 -7 H24 V-1 M12 8 H24 V2",
					fill: "none",
					stroke: "#547f9e",
					"stroke-width": "4"
				}, null, -1)])], 8, _hoisted_8$1)
			])), _cache[4] || (_cache[4] = createBaseVNode("span", { class: "monitor-caption" }, "二维姿态示意 · 非实际空间位置", -1))]),
			createBaseVNode("dl", _hoisted_9$1, [(openBlock(true), createElementBlock(Fragment, null, renderList(_ctx.joints, (joint) => {
				return openBlock(), createElementBlock("div", { key: joint.name }, [createBaseVNode("dt", null, toDisplayString(joint.name), 1), createBaseVNode("dd", null, toDisplayString(joint.value), 1)]);
			}), 128)), createBaseVNode("div", _hoisted_10$1, [_cache[5] || (_cache[5] = createBaseVNode("dt", null, "J7 开度", -1)), createBaseVNode("dd", null, toDisplayString(_ctx.hand), 1)])]),
			createBaseVNode("section", _hoisted_11$1, [createBaseVNode("div", null, [_cache[6] || (_cache[6] = createBaseVNode("span", null, "回放进度", -1)), createBaseVNode("b", null, toDisplayString(_ctx.progress.completed) + " / " + toDisplayString(_ctx.progress.total), 1)]), createBaseVNode("progress", {
				value: _ctx.progress.percent,
				max: "100",
				"aria-label": "示例任务完成百分比"
			}, null, 8, _hoisted_12$1)]),
			_cache[8] || (_cache[8] = createBaseVNode("footer", { class: "monitor-footer" }, "三页共用此监控区。测试数据仅在本预览内变化，不连接机械臂。", -1))
		]);
	}
	// test/split-layout/src/MonitorPanel/MonitorPanel.vue
	var MonitorPanel_default = /*#__PURE__*/ _plugin_vue_export_helper_default(MonitorPanel_js_vue_type_script_src_true_lang_default, [["render", render$1]]);
	// test/split-layout/src/Workbench/Workbench.js?vue&type=script&src=true&lang.js
	var Workbench_js_vue_type_script_src_true_lang_default = {
		...Integrated_default,
		components: {
			...Integrated_default.components,
			MonitorPanel: MonitorPanel_default
		},
		setup(props, context) {
			const state = Integrated_default.setup(props, context);
			const stage = /* @__PURE__ */ ref(null);
			const controlWidth = /* @__PURE__ */ ref(720);
			const resizing = /* @__PURE__ */ ref(false);
			function setControlWidth(width) {
				const available = stage.value?.clientWidth || 1e3;
				controlWidth.value = Math.round(Math.max(540, Math.min(900, available - 210, width)));
			}
			function beginResize(event) {
				if (event.button !== 0) return;
				resizing.value = true;
				event.currentTarget.setPointerCapture(event.pointerId);
			}
			function moveResize(event) {
				if (!resizing.value || !stage.value) return;
				setControlWidth(stage.value.getBoundingClientRect().right - event.clientX);
			}
			function endResize() {
				resizing.value = false;
			}
			function resizeBy(step) {
				setControlWidth(controlWidth.value + step);
			}
			return {
				...state,
				stage,
				controlWidth,
				resizing,
				beginResize,
				moveResize,
				endResize,
				resizeBy
			};
		}
	};
	// test/split-layout/src/Workbench/page.html?vue&type=template&src=true&lang.js
	var _hoisted_1 = { class: "integrated-host split-preview" };
	var _hoisted_2 = ["data-page", "data-status-channel"];
	var _hoisted_3 = { class: "system-strip" };
	var _hoisted_4 = { class: "preview-label" };
	var _hoisted_5 = { class: "app-header" };
	var _hoisted_6 = { class: "brand-mark" };
	var _hoisted_7 = { "aria-label": "工作台页面" };
	var _hoisted_8 = ["aria-current", "onClick"];
	var _hoisted_9 = {
		class: "connection-bar",
		"aria-label": "连接与快捷控制"
	};
	var _hoisted_10 = { class: "command-field port-field" };
	var _hoisted_11 = [
		"title",
		"placeholder",
		"disabled"
	];
	var _hoisted_12 = { id: "integrated-ports" };
	var _hoisted_13 = ["value"];
	var _hoisted_14 = ["aria-busy", "disabled"];
	var _hoisted_15 = { class: "command-field baud-field" };
	var _hoisted_16 = ["aria-busy", "disabled"];
	var _hoisted_17 = ["disabled"];
	var _hoisted_18 = ["disabled"];
	var _hoisted_19 = ["disabled", "title"];
	var _hoisted_20 = { class: "connection-status" };
	var _hoisted_21 = { class: "robot-status" };
	var _hoisted_22 = ["title"];
	var _hoisted_23 = { class: "workspace-body" };
	var _hoisted_24 = ["aria-valuenow"];
	var _hoisted_25 = { class: "page-content control-panel" };
	var _hoisted_26 = {
		class: "terminal-panel",
		"aria-label": "设备终端"
	};
	var _hoisted_27 = { class: "terminal-heading" };
	var _hoisted_28 = { class: "terminal-tools" };
	var _hoisted_29 = ["onClick"];
	var _hoisted_30 = ["aria-pressed"];
	var _hoisted_31 = ["title", "data-transaction"];
	var _hoisted_32 = ["aria-label"];
	var _hoisted_33 = {
		key: 0,
		class: "log-empty"
	};
	var _hoisted_34 = {
		key: 0,
		class: "terminal-suggestions",
		"aria-label": "命令补全候选"
	};
	var _hoisted_35 = ["title", "onClick"];
	var _hoisted_36 = ["disabled"];
	var _hoisted_37 = {
		class: "confirm-dialog",
		role: "dialog",
		"aria-modal": "true",
		"aria-labelledby": "confirmation-title"
	};
	var _hoisted_38 = { id: "confirmation-title" };
	var _hoisted_39 = { class: "confirmation-check" };
	var _hoisted_40 = { class: "dialog-actions" };
	var _hoisted_41 = ["disabled"];
	function render(_ctx, _cache, $props, $setup, $data, $options) {
		const _component_Icon = resolveComponent("Icon");
		const _component_BaudRate = resolveComponent("BaudRate");
		const _component_DeviceDiagnostics = resolveComponent("DeviceDiagnostics");
		const _component_MonitorPanel = resolveComponent("MonitorPanel");
		return openBlock(), createElementBlock("div", _hoisted_1, [createBaseVNode("div", {
			class: "integrated-shell",
			"data-page": _ctx.page,
			"data-status-channel": _ctx.state.statusChannel
		}, [
			createBaseVNode("div", _hoisted_3, [createBaseVNode("span", null, [createVNode(_component_Icon, { name: "grid" }), createTextVNode(toDisplayString(_ctx.current.name), 1)]), createBaseVNode("span", _hoisted_4, "分栏布局测试版 · v" + toDisplayString(_ctx.version) + " · 离线交互", 1)]),
			createBaseVNode("header", _hoisted_5, [createBaseVNode("a", {
				class: "brand",
				href: "#settings",
				onClick: _cache[0] || (_cache[0] = withModifiers(($event) => _ctx.page = "settings", ["prevent"]))
			}, [
				createBaseVNode("span", _hoisted_6, [createVNode(_component_Icon, { name: "motion" })]),
				_cache[30] || (_cache[30] = createBaseVNode("b", null, "T3", -1)),
				_cache[31] || (_cache[31] = createBaseVNode("span", null, "分栏布局预览", -1))
			]), createBaseVNode("nav", _hoisted_7, [(openBlock(true), createElementBlock(Fragment, null, renderList(_ctx.pages, (item) => {
				return openBlock(), createElementBlock("button", {
					key: item.key,
					class: normalizeClass({ active: _ctx.page === item.key }),
					"aria-current": _ctx.page === item.key ? "page" : void 0,
					onClick: ($event) => _ctx.page = item.key
				}, [createVNode(_component_Icon, { name: item.icon }, null, 8, ["name"]), createTextVNode(toDisplayString(item.name), 1)], 10, _hoisted_8);
			}), 128))])]),
			createBaseVNode("section", _hoisted_9, [
				createBaseVNode("div", _hoisted_10, [
					_cache[32] || (_cache[32] = createBaseVNode("label", {
						class: "segment-label",
						for: "integrated-port"
					}, [createBaseVNode("b", null, "PORT"), createBaseVNode("span", null, "端口")], -1)),
					withDirectives(createBaseVNode("input", {
						id: "integrated-port",
						"onUpdate:modelValue": _cache[1] || (_cache[1] = ($event) => _ctx.connection.port = $event),
						list: "integrated-ports",
						"aria-label": "设备端口",
						title: _ctx.connection.port || (_ctx.connection.scanned ? "未识别串口，可刷新或手动输入端口" : "选择或输入设备端口"),
						placeholder: _ctx.connection.scanned && !_ctx.connection.ports.length ? "未识别" : _ctx.edition === "ros2" ? "/dev/ttyUSB0" : "选择串口",
						disabled: !_ctx.bench.connectionControls.value.canEdit
					}, null, 8, _hoisted_11), [[vModelText, _ctx.connection.port]]),
					createBaseVNode("datalist", _hoisted_12, [(openBlock(true), createElementBlock(Fragment, null, renderList(_ctx.connection.ports, (item) => {
						return openBlock(), createElementBlock("option", {
							key: item.device,
							value: item.device
						}, toDisplayString(item.description), 9, _hoisted_13);
					}), 128))]),
					createBaseVNode("button", {
						class: "connection-refresh",
						type: "button",
						title: "重新扫描可用串口",
						"aria-label": "刷新串口",
						"aria-busy": _ctx.connection.scanning,
						disabled: !_ctx.bench.connectionControls.value.canScan,
						onClick: _cache[2] || (_cache[2] = (...args) => _ctx.bench.scan && _ctx.bench.scan(...args))
					}, [createVNode(_component_Icon, { name: "refresh" }), createBaseVNode("span", null, toDisplayString(_ctx.connection.scanning ? "刷新中" : "刷新"), 1)], 8, _hoisted_14)
				]),
				createBaseVNode("div", _hoisted_15, [_cache[33] || (_cache[33] = createBaseVNode("label", {
					class: "segment-label",
					for: "integrated-baud"
				}, [createBaseVNode("b", null, "BAUD"), createBaseVNode("span", null, "波特率")], -1)), createVNode(_component_BaudRate, {
					modelValue: _ctx.connection.baudrate,
					"onUpdate:modelValue": _cache[3] || (_cache[3] = ($event) => _ctx.connection.baudrate = $event),
					disabled: !_ctx.bench.connectionControls.value.canEdit
				}, null, 8, ["modelValue", "disabled"])]),
				createBaseVNode("button", {
					class: normalizeClass(["button connect-button", { "is-connected": _ctx.bench.connectionControls.value.attached }]),
					"aria-busy": Boolean(_ctx.connection.phase),
					disabled: !_ctx.bench.connectionControls.value.canToggle,
					onClick: _cache[4] || (_cache[4] = (...args) => _ctx.bench.connect && _ctx.bench.connect(...args))
				}, [createVNode(_component_Icon, { name: "plug" }), createTextVNode(" " + toDisplayString(_ctx.bench.connectionControls.value.label), 1)], 10, _hoisted_16),
				createBaseVNode("button", {
					class: "quick tone-red",
					disabled: !_ctx.bench.controls.value.canStop,
					onClick: _cache[5] || (_cache[5] = ($event) => _ctx.bench.control("stop"))
				}, [_cache[34] || (_cache[34] = createBaseVNode("b", null, "E-STOP", -1)), createBaseVNode("span", null, toDisplayString(_ctx.state.status.simulation ? "停止模拟" : "软件急停"), 1)], 8, _hoisted_17),
				createBaseVNode("button", {
					class: "quick tone-orange",
					disabled: !_ctx.bench.controls.value.canPause || _ctx.bench.controlBusy.value,
					onClick: _cache[6] || (_cache[6] = ($event) => _ctx.bench.control("pause"))
				}, [..._cache[35] || (_cache[35] = [createBaseVNode("b", null, "PAUSE", -1), createBaseVNode("span", null, "暂停", -1)])], 8, _hoisted_18),
				createBaseVNode("button", {
					class: "quick tone-teal",
					disabled: !_ctx.bench.controls.value.canResume || _ctx.bench.controlBusy.value,
					title: _ctx.bench.controls.value.resumeTitle,
					onClick: _cache[7] || (_cache[7] = ($event) => _ctx.bench.control("resume"))
				}, [_cache[36] || (_cache[36] = createBaseVNode("b", null, "RESUME", -1)), createBaseVNode("span", null, toDisplayString(_ctx.bench.controls.value.resumeLabel), 1)], 8, _hoisted_19),
				createBaseVNode("div", _hoisted_20, [_cache[37] || (_cache[37] = createBaseVNode("span", null, "连接状态", -1)), createBaseVNode("b", null, [createBaseVNode("i", { class: normalizeClass({ online: _ctx.state.status.connected }) }, null, 2), createTextVNode(toDisplayString(_ctx.state.status.connected ? "已连接" : "未连接"), 1)])]),
				createBaseVNode("div", _hoisted_21, [_cache[38] || (_cache[38] = createBaseVNode("span", null, "机械臂状态", -1)), createBaseVNode("b", { title: _ctx.bench.robotName.value }, [createBaseVNode("i", { class: normalizeClass({ online: _ctx.state.status.enabled }) }, null, 2), createTextVNode(toDisplayString(_ctx.bench.robotName.value), 1)], 8, _hoisted_22)])
			]),
			createVNode(_component_DeviceDiagnostics, { bench: _ctx.bench }, null, 8, ["bench"]),
			createBaseVNode("div", _hoisted_23, [createBaseVNode("div", {
				ref: "stage",
				class: "split-stage",
				style: normalizeStyle({ "--control-width": `${_ctx.controlWidth}px` })
			}, [
				createVNode(_component_MonitorPanel, { bench: _ctx.bench }, null, 8, ["bench"]),
				createBaseVNode("div", {
					class: normalizeClass(["split-handle", { "is-resizing": _ctx.resizing }]),
					role: "separator",
					"aria-label": "调整监控与控制区宽度",
					"aria-orientation": "vertical",
					"aria-valuenow": _ctx.controlWidth,
					"aria-valuemin": 540,
					"aria-valuemax": 900,
					tabindex: "0",
					title: "拖动调整左右宽度，或用左右方向键调整",
					onPointerdown: _cache[8] || (_cache[8] = (...args) => _ctx.beginResize && _ctx.beginResize(...args)),
					onPointermove: _cache[9] || (_cache[9] = (...args) => _ctx.moveResize && _ctx.moveResize(...args)),
					onPointerup: _cache[10] || (_cache[10] = (...args) => _ctx.endResize && _ctx.endResize(...args)),
					onPointercancel: _cache[11] || (_cache[11] = (...args) => _ctx.endResize && _ctx.endResize(...args)),
					onLostpointercapture: _cache[12] || (_cache[12] = (...args) => _ctx.endResize && _ctx.endResize(...args)),
					onKeydown: [_cache[13] || (_cache[13] = withKeys(withModifiers(($event) => _ctx.resizeBy(20), ["prevent"]), ["left"])), _cache[14] || (_cache[14] = withKeys(withModifiers(($event) => _ctx.resizeBy(-20), ["prevent"]), ["right"]))]
				}, null, 42, _hoisted_24),
				createBaseVNode("main", _hoisted_25, [(openBlock(), createBlock(KeepAlive, null, [(openBlock(), createBlock(resolveDynamicComponent(_ctx.current.component), { bench: _ctx.bench }, null, 8, ["bench"]))], 1024))])
			], 4), createBaseVNode("section", _hoisted_26, [
				createBaseVNode("div", _hoisted_27, [createBaseVNode("span", null, [
					createVNode(_component_Icon, { name: "terminal" }),
					_cache[39] || (_cache[39] = createTextVNode("设备命令行", -1)),
					_cache[40] || (_cache[40] = createBaseVNode("small", null, "操作收发 · 自动轮询隐藏", -1))
				]), createBaseVNode("div", _hoisted_28, [
					(openBlock(), createElementBlock(Fragment, null, renderList([
						{
							key: "all",
							name: "全部"
						},
						{
							key: "tx",
							name: "发送"
						},
						{
							key: "rx",
							name: "接收"
						},
						{
							key: "error",
							name: "异常"
						}
					], (item) => {
						return createBaseVNode("button", {
							key: item.key,
							class: normalizeClass({ active: _ctx.filter === item.key }),
							onClick: ($event) => _ctx.filter = item.key
						}, toDisplayString(item.name), 11, _hoisted_29);
					}), 64)),
					createBaseVNode("button", {
						"aria-pressed": _ctx.followOutput,
						onClick: _cache[15] || (_cache[15] = (...args) => _ctx.toggleFollow && _ctx.toggleFollow(...args))
					}, toDisplayString(_ctx.followOutput ? "跟随回显" : "暂停滚动"), 9, _hoisted_30),
					createBaseVNode("button", { onClick: _cache[16] || (_cache[16] = (...args) => _ctx.bench.exportLogs && _ctx.bench.exportLogs(...args)) }, "导出"),
					createBaseVNode("button", { onClick: _cache[17] || (_cache[17] = (...args) => _ctx.bench.clearLogs && _ctx.bench.clearLogs(...args)) }, "清空")
				])]),
				createBaseVNode("div", {
					ref: "terminal",
					class: "terminal-output",
					role: "log",
					"aria-live": "off",
					onScroll: _cache[18] || (_cache[18] = (...args) => _ctx.trackScroll && _ctx.trackScroll(...args))
				}, [(openBlock(true), createElementBlock(Fragment, null, renderList(_ctx.lines, (row) => {
					return openBlock(), createElementBlock("div", {
						key: row.id,
						class: normalizeClass(["log-line", [row.direction, { "device-error": row.error }]]),
						title: row.text,
						"data-transaction": row.transactionId
					}, [
						createBaseVNode("time", null, toDisplayString(row.at), 1),
						createBaseVNode("b", { "aria-label": {
							tx: "发送",
							rx: "接收",
							error: "异常",
							system: "系统"
						}[row.direction] }, toDisplayString(row.marker), 9, _hoisted_32),
						createBaseVNode("span", null, toDisplayString(row.displayText), 1)
					], 10, _hoisted_31);
				}), 128)), !_ctx.lines.length ? (openBlock(), createElementBlock("div", _hoisted_33, "暂无匹配信息")) : createCommentVNode("v-if", true)], 544),
				_ctx.suggestions.length ? (openBlock(), createElementBlock("div", _hoisted_34, [(openBlock(true), createElementBlock(Fragment, null, renderList(_ctx.suggestions, (item) => {
					return openBlock(), createElementBlock("button", {
						key: item.name,
						type: "button",
						title: item.description,
						onClick: ($event) => _ctx.choose(item)
					}, toDisplayString(item.name), 9, _hoisted_35);
				}), 128))])) : createCommentVNode("v-if", true),
				createBaseVNode("form", {
					class: "terminal-form",
					onSubmit: _cache[25] || (_cache[25] = withModifiers((...args) => _ctx.submit && _ctx.submit(...args), ["prevent"]))
				}, [
					_cache[42] || (_cache[42] = createBaseVNode("span", null, "›", -1)),
					withDirectives(createBaseVNode("input", {
						"onUpdate:modelValue": _cache[19] || (_cache[19] = ($event) => _ctx.input = $event),
						"aria-label": "终端命令",
						placeholder: "输入命令，例如 #STATUS；↑ ↓ 历史，Tab 补全",
						spellcheck: "false",
						onInput: _cache[20] || (_cache[20] = ($event) => _ctx.suggestions = []),
						onKeydown: [
							_cache[21] || (_cache[21] = withKeys(withModifiers((...args) => _ctx.complete && _ctx.complete(...args), ["prevent"]), ["tab"])),
							_cache[22] || (_cache[22] = withKeys(($event) => _ctx.suggestions = [], ["esc"])),
							_cache[23] || (_cache[23] = withKeys(withModifiers(($event) => _ctx.recall(-1), ["prevent"]), ["up"])),
							_cache[24] || (_cache[24] = withKeys(withModifiers(($event) => _ctx.recall(1), ["prevent"]), ["down"]))
						]
					}, null, 544), [[vModelText, _ctx.input]]),
					createBaseVNode("button", {
						class: "button",
						disabled: _ctx.state.busy || !_ctx.input.trim() || !_ctx.state.status.connected
					}, [_cache[41] || (_cache[41] = createTextVNode("发送", -1)), createVNode(_component_Icon, { name: "arrow" })], 8, _hoisted_36)
				], 32)
			])])
		], 8, _hoisted_2), _ctx.bench.dialog.value ? (openBlock(), createElementBlock("div", {
			key: 0,
			class: "dialog-backdrop",
			onKeydown: _cache[29] || (_cache[29] = withKeys(($event) => _ctx.bench.finishConfirm(false), ["esc"]))
		}, [createBaseVNode("section", _hoisted_37, [
			createBaseVNode("h2", _hoisted_38, toDisplayString(_ctx.bench.dialog.value.title), 1),
			createBaseVNode("p", null, toDisplayString(_ctx.bench.dialog.value.message), 1),
			createBaseVNode("label", _hoisted_39, [withDirectives(createBaseVNode("input", {
				"onUpdate:modelValue": _cache[26] || (_cache[26] = ($event) => _ctx.bench.confirmed.value = $event),
				type: "checkbox"
			}, null, 512), [[vModelCheckbox, _ctx.bench.confirmed.value]]), _cache[43] || (_cache[43] = createTextVNode("我已核对现场条件，可以执行", -1))]),
			createBaseVNode("div", _hoisted_40, [createBaseVNode("button", {
				class: "button",
				onClick: _cache[27] || (_cache[27] = ($event) => _ctx.bench.finishConfirm(false))
			}, "返回"), createBaseVNode("button", {
				class: "button primary",
				disabled: !_ctx.bench.confirmed.value,
				onClick: _cache[28] || (_cache[28] = ($event) => _ctx.bench.finishConfirm(true))
			}, "确认执行", 8, _hoisted_41)])
		])], 32)) : createCommentVNode("v-if", true)]);
	}
	// test/split-layout/src/main.js
	createApp(/* @__PURE__ */ _plugin_vue_export_helper_default(Workbench_js_vue_type_script_src_true_lang_default, [["render", render]]), {
		edition: "local",
		version: {
			name: "t3-split-layout-preview",
			version: "0.1.4",
			"private": true,
			type: "module",
			scripts: {
				"build": "node build.mjs",
				"check": "node build.mjs --check && node check.mjs"
			}
		}.version
	}).mount("#app");
})();
