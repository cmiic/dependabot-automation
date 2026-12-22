var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __commonJS = (cb, mod) => function __require() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// node_modules/toml/lib/parser.js
var require_parser = __commonJS({
  "node_modules/toml/lib/parser.js"(exports, module) {
    "use strict";
    var peg$SyntaxError = class extends SyntaxError {
      constructor(message, expected, found, location) {
        super(message);
        this.expected = expected;
        this.found = found;
        this.location = location;
        this.name = "SyntaxError";
      }
      format(sources) {
        let str = "Error: " + this.message;
        if (this.location) {
          let src = null;
          const st = sources.find((s2) => s2.source === this.location.source);
          if (st) {
            src = st.text.split(/\r\n|\n|\r/g);
          }
          const s = this.location.start;
          const offset_s = this.location.source && typeof this.location.source.offset === "function" ? this.location.source.offset(s) : s;
          const loc = this.location.source + ":" + offset_s.line + ":" + offset_s.column;
          if (src) {
            const e = this.location.end;
            const filler = "".padEnd(offset_s.line.toString().length, " ");
            const line = src[s.line - 1];
            const last = s.line === e.line ? e.column : line.length + 1;
            const hatLen = last - s.column || 1;
            str += "\n --> " + loc + "\n" + filler + " |\n" + offset_s.line + " | " + line + "\n" + filler + " | " + "".padEnd(s.column - 1, " ") + "".padEnd(hatLen, "^");
          } else {
            str += "\n at " + loc;
          }
        }
        return str;
      }
      static buildMessage(expected, found) {
        function hex(ch) {
          return ch.codePointAt(0).toString(16).toUpperCase();
        }
        const nonPrintable = Object.prototype.hasOwnProperty.call(RegExp.prototype, "unicode") ? new RegExp("[\\p{C}\\p{Mn}\\p{Mc}]", "gu") : null;
        function unicodeEscape(s) {
          if (nonPrintable) {
            return s.replace(nonPrintable, (ch) => "\\u{" + hex(ch) + "}");
          }
          return s;
        }
        function literalEscape(s) {
          return unicodeEscape(s.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\0/g, "\\0").replace(/\t/g, "\\t").replace(/\n/g, "\\n").replace(/\r/g, "\\r").replace(/[\x00-\x0F]/g, (ch) => "\\x0" + hex(ch)).replace(/[\x10-\x1F\x7F-\x9F]/g, (ch) => "\\x" + hex(ch)));
        }
        function classEscape(s) {
          return unicodeEscape(s.replace(/\\/g, "\\\\").replace(/\]/g, "\\]").replace(/\^/g, "\\^").replace(/-/g, "\\-").replace(/\0/g, "\\0").replace(/\t/g, "\\t").replace(/\n/g, "\\n").replace(/\r/g, "\\r").replace(/[\x00-\x0F]/g, (ch) => "\\x0" + hex(ch)).replace(/[\x10-\x1F\x7F-\x9F]/g, (ch) => "\\x" + hex(ch)));
        }
        const DESCRIBE_EXPECTATION_FNS = {
          literal(expectation) {
            return '"' + literalEscape(expectation.text) + '"';
          },
          class(expectation) {
            const escapedParts = expectation.parts.map(
              (part) => Array.isArray(part) ? classEscape(part[0]) + "-" + classEscape(part[1]) : classEscape(part)
            );
            return "[" + (expectation.inverted ? "^" : "") + escapedParts.join("") + "]" + (expectation.unicode ? "u" : "");
          },
          any() {
            return "any character";
          },
          end() {
            return "end of input";
          },
          other(expectation) {
            return expectation.description;
          }
        };
        function describeExpectation(expectation) {
          return DESCRIBE_EXPECTATION_FNS[expectation.type](expectation);
        }
        function describeExpected(expected2) {
          const descriptions = expected2.map(describeExpectation);
          descriptions.sort();
          if (descriptions.length > 0) {
            let j = 1;
            for (let i = 1; i < descriptions.length; i++) {
              if (descriptions[i - 1] !== descriptions[i]) {
                descriptions[j] = descriptions[i];
                j++;
              }
            }
            descriptions.length = j;
          }
          switch (descriptions.length) {
            case 1:
              return descriptions[0];
            case 2:
              return descriptions[0] + " or " + descriptions[1];
            default:
              return descriptions.slice(0, -1).join(", ") + ", or " + descriptions[descriptions.length - 1];
          }
        }
        function describeFound(found2) {
          return found2 ? '"' + literalEscape(found2) + '"' : "end of input";
        }
        return "Expected " + describeExpected(expected) + " but " + describeFound(found) + " found.";
      }
    };
    function peg$parse(input, options) {
      options = options !== void 0 ? options : {};
      const peg$FAILED = {};
      const peg$source = options.grammarSource;
      const peg$startRuleFunctions = {
        start: peg$parsestart
      };
      let peg$startRuleFunction = peg$parsestart;
      const peg$c0 = "#";
      const peg$c1 = "[";
      const peg$c2 = "]";
      const peg$c3 = ".";
      const peg$c4 = "=";
      const peg$c5 = "inf";
      const peg$c6 = "nan";
      const peg$c7 = '"""';
      const peg$c8 = '"';
      const peg$c9 = "'''";
      const peg$c10 = "'";
      const peg$c11 = "\\";
      const peg$c12 = "\r\n";
      const peg$c13 = '""';
      const peg$c14 = "''";
      const peg$c15 = "0";
      const peg$c16 = "0x";
      const peg$c17 = "0o";
      const peg$c18 = "0b";
      const peg$c19 = "true";
      const peg$c20 = "false";
      const peg$c21 = ",";
      const peg$c22 = "{";
      const peg$c23 = "}";
      const peg$c24 = "-";
      const peg$c25 = ":";
      const peg$c26 = "z";
      const peg$c27 = "t";
      const peg$c28 = " ";
      const peg$c29 = "\n";
      const peg$c30 = "\r";
      const peg$c31 = "\uFEFF";
      const peg$c32 = "\\U";
      const peg$c33 = "\\u";
      const peg$c34 = "\\x";
      const peg$r0 = /^[\t -~\x80-\uFFFF]/;
      const peg$r1 = /^[+\-]/;
      const peg$r2 = /^[^"\\\0-\b\v-\x1F\x7F\r]/;
      const peg$r3 = /^[^'\0-\b\v-\x1F\x7F\r]/;
      const peg$r4 = /^[^"\\\0-\b\n-\x1F\x7F]/;
      const peg$r5 = /^[^'\0-\b\n-\x1F\x7F]/;
      const peg$r6 = /^[eE]/;
      const peg$r7 = /^[0-9_]/;
      const peg$r8 = /^[1-9]/;
      const peg$r9 = /^[_]/;
      const peg$r10 = /^[0-9]/;
      const peg$r11 = /^[0-9a-fA-F]/;
      const peg$r12 = /^[0-7]/;
      const peg$r13 = /^[01]/;
      const peg$r14 = /^[ \t]/;
      const peg$r15 = /^[A-Za-z0-9_\-]/;
      const peg$r16 = /^["\\btnfre]/;
      const peg$e0 = peg$literalExpectation("#", false);
      const peg$e1 = peg$classExpectation(["	", [" ", "~"], ["\x80", "\uFFFF"]], false, false, false);
      const peg$e2 = peg$literalExpectation("[", false);
      const peg$e3 = peg$literalExpectation("]", false);
      const peg$e4 = peg$literalExpectation(".", false);
      const peg$e5 = peg$literalExpectation("=", false);
      const peg$e6 = peg$classExpectation(["+", "-"], false, false, false);
      const peg$e7 = peg$literalExpectation("inf", false);
      const peg$e8 = peg$literalExpectation("nan", false);
      const peg$e9 = peg$literalExpectation('"""', false);
      const peg$e10 = peg$literalExpectation('"', false);
      const peg$e11 = peg$literalExpectation("'''", false);
      const peg$e12 = peg$literalExpectation("'", false);
      const peg$e13 = peg$literalExpectation("\\", false);
      const peg$e14 = peg$anyExpectation();
      const peg$e15 = peg$literalExpectation("\r\n", false);
      const peg$e16 = peg$classExpectation(['"', "\\", ["\0", "\b"], ["\v", ""], "\x7F", "\r"], true, false, false);
      const peg$e17 = peg$literalExpectation('""', false);
      const peg$e18 = peg$classExpectation(["'", ["\0", "\b"], ["\v", ""], "\x7F", "\r"], true, false, false);
      const peg$e19 = peg$literalExpectation("''", false);
      const peg$e20 = peg$classExpectation(['"', "\\", ["\0", "\b"], ["\n", ""], "\x7F"], true, false, false);
      const peg$e21 = peg$classExpectation(["'", ["\0", "\b"], ["\n", ""], "\x7F"], true, false, false);
      const peg$e22 = peg$classExpectation(["e", "E"], false, false, false);
      const peg$e23 = peg$literalExpectation("0", false);
      const peg$e24 = peg$literalExpectation("0x", false);
      const peg$e25 = peg$literalExpectation("0o", false);
      const peg$e26 = peg$literalExpectation("0b", false);
      const peg$e27 = peg$classExpectation([["0", "9"], "_"], false, false, false);
      const peg$e28 = peg$classExpectation([["1", "9"]], false, false, false);
      const peg$e29 = peg$classExpectation(["_"], false, false, false);
      const peg$e30 = peg$classExpectation([["0", "9"]], false, false, false);
      const peg$e31 = peg$classExpectation([["0", "9"], ["a", "f"], ["A", "F"]], false, false, false);
      const peg$e32 = peg$classExpectation([["0", "7"]], false, false, false);
      const peg$e33 = peg$classExpectation(["0", "1"], false, false, false);
      const peg$e34 = peg$literalExpectation("true", false);
      const peg$e35 = peg$literalExpectation("false", false);
      const peg$e36 = peg$literalExpectation(",", false);
      const peg$e37 = peg$literalExpectation("{", false);
      const peg$e38 = peg$literalExpectation("}", false);
      const peg$e39 = peg$literalExpectation("-", false);
      const peg$e40 = peg$literalExpectation(":", false);
      const peg$e41 = peg$literalExpectation("Z", true);
      const peg$e42 = peg$literalExpectation("T", true);
      const peg$e43 = peg$literalExpectation(" ", false);
      const peg$e44 = peg$classExpectation([" ", "	"], false, false, false);
      const peg$e45 = peg$literalExpectation("\n", false);
      const peg$e46 = peg$literalExpectation("\r", false);
      const peg$e47 = peg$literalExpectation("\uFEFF", false);
      const peg$e48 = peg$classExpectation([["A", "Z"], ["a", "z"], ["0", "9"], "_", "-"], false, false, false);
      const peg$e49 = peg$classExpectation(['"', "\\", "b", "t", "n", "f", "r", "e"], false, false, false);
      const peg$e50 = peg$literalExpectation("\\U", false);
      const peg$e51 = peg$literalExpectation("\\u", false);
      const peg$e52 = peg$literalExpectation("\\x", false);
      function peg$f0() {
        return nodes;
      }
      function peg$f1(name) {
        addNode(node("ArrayPath", name, offset()));
      }
      function peg$f2(name) {
        addNode(node("ObjectPath", name, offset()));
      }
      function peg$f3(parts, name) {
        return parts.concat(name);
      }
      function peg$f4(name) {
        return [name];
      }
      function peg$f5(name) {
        return name;
      }
      function peg$f6(name) {
        return name;
      }
      function peg$f7(keys, value) {
        addNode(node("Assign", value, offset(), keys));
      }
      function peg$f8(node2) {
        return node2.value;
      }
      function peg$f9(node2) {
        return node2.value;
      }
      function peg$f10() {
        if (++depth > MAX_DEPTH) {
          depth--;
          genError("Maximum nesting depth of " + MAX_DEPTH + " exceeded.", offset());
        }
        return true;
      }
      function peg$f11(v) {
        return v;
      }
      function peg$f12(v) {
        depth--;
        return v;
      }
      function peg$f13() {
        depth--;
        return false;
      }
      function peg$f14(sign) {
        return node("Float", sign === "-" ? -Infinity : Infinity, offset());
      }
      function peg$f15(sign) {
        return node("Float", NaN, offset());
      }
      function peg$f16(body) {
        return node("String", body, offset());
      }
      function peg$f17(chars) {
        return node("String", chars.join(""), offset());
      }
      function peg$f18(body) {
        return node("String", body, offset());
      }
      function peg$f19(chars) {
        return node("String", chars.join(""), offset());
      }
      function peg$f20(head, parts, tail) {
        var result = head.join("");
        for (var i = 0; i < parts.length; i++) {
          result += parts[i][0] + parts[i][1].join("");
        }
        return result + (tail || "");
      }
      function peg$f21() {
        genError("Invalid escape sequence", offset());
      }
      function peg$f22() {
        return "\n";
      }
      function peg$f23() {
        return "";
      }
      function peg$f24() {
        return '""';
      }
      function peg$f25() {
        return '"';
      }
      function peg$f26() {
        return '""';
      }
      function peg$f27() {
        return '"';
      }
      function peg$f28(head, parts, tail) {
        var result = head.join("");
        for (var i = 0; i < parts.length; i++) {
          result += parts[i][0] + parts[i][1].join("");
        }
        return result + (tail || "");
      }
      function peg$f29() {
        return "\n";
      }
      function peg$f30() {
        return "''";
      }
      function peg$f31() {
        return "'";
      }
      function peg$f32() {
        return "''";
      }
      function peg$f33() {
        return "'";
      }
      function peg$f34() {
        genError("Invalid escape sequence", offset());
      }
      function peg$f35(left, right) {
        return node("Float", parseFloat(stripUnderscores(left + "e" + right)), offset());
      }
      function peg$f36(text2) {
        return node("Float", parseFloat(stripUnderscores(text2)), offset());
      }
      function peg$f37(sign, digits, frac) {
        return (sign === "-" ? "-" : "") + digits + "." + frac;
      }
      function peg$f38(sign, digits, frac) {
        return (sign === "-" ? "-" : "") + digits + "." + frac;
      }
      function peg$f39(sign, digits) {
        return (sign === "-" ? "-" : "") + digits;
      }
      function peg$f40() {
        return "0";
      }
      function peg$f41(sign, digits) {
        return (sign || "") + digits;
      }
      function peg$f42(digits) {
        return integerNode(16, digits, offset());
      }
      function peg$f43(digits) {
        return integerNode(8, digits, offset());
      }
      function peg$f44(digits) {
        return integerNode(2, digits, offset());
      }
      function peg$f45(text2) {
        return integerNode(10, text2, offset());
      }
      function peg$f46(sign) {
        return (sign || "") + "0";
      }
      function peg$f47(sign, digits) {
        return (sign || "") + digits;
      }
      function peg$f48() {
        return node("Boolean", true, offset());
      }
      function peg$f49() {
        return node("Boolean", false, offset());
      }
      function peg$f50() {
        return node("Array", [], offset());
      }
      function peg$f51(head, v) {
        return v;
      }
      function peg$f52(head, tail) {
        tail.unshift(head);
        return node("Array", tail, offset());
      }
      function peg$f53() {
        return node("InlineTable", [], offset());
      }
      function peg$f54(head, e) {
        return e;
      }
      function peg$f55(head, tail) {
        tail.unshift(head);
        return node("InlineTable", tail, offset());
      }
      function peg$f56(keys, value) {
        return node("InlineTableValue", value, offset(), keys);
      }
      function peg$f57(parts, last) {
        return parts.concat(last);
      }
      function peg$f58(k) {
        return [k];
      }
      function peg$f59(k) {
        return k;
      }
      function peg$f60(t, frac) {
        return frac ? t + frac : t;
      }
      function peg$f61(t) {
        return t + ":00";
      }
      function peg$f62() {
        return "Z";
      }
      function peg$f63(d, t, o) {
        var off = offset();
        validateDate(d, off);
        validateTime(t, off);
        validateOffset(o, off);
        var n = node("Date", /* @__PURE__ */ new Date(d + "T" + t + o), off);
        n.raw = d + "T" + t;
        n.tz = o;
        return n;
      }
      function peg$f64(d, t) {
        var off = offset();
        validateDate(d, off);
        validateTime(t, off);
        return node("LocalDateTime", d + "T" + t, off);
      }
      function peg$f65(d) {
        var off = offset();
        validateDate(d, off);
        return node("LocalDate", d, off);
      }
      function peg$f66(t) {
        var off = offset();
        validateTime(t, off);
        return node("LocalTime", t, off);
      }
      function peg$f67(ch) {
        return ch === "n" ? "\n" : ch === "t" ? "	" : ch === "r" ? "\r" : ch === "\\" ? "\\" : ch === '"' ? '"' : ch === "b" ? "\b" : ch === "f" ? "\f" : "\x1B";
      }
      function peg$f68(digits) {
        return convertCodePoint(digits);
      }
      function peg$f69(digits) {
        return convertCodePoint(digits);
      }
      function peg$f70(digits) {
        return convertCodePoint(digits);
      }
      let peg$currPos = options.peg$currPos | 0;
      let peg$savedPos = peg$currPos;
      const peg$posDetailsCache = [{ line: 1, column: 1 }];
      let peg$maxFailPos = peg$currPos;
      let peg$maxFailExpected = options.peg$maxFailExpected || [];
      let peg$silentFails = options.peg$silentFails | 0;
      let peg$result;
      if (options.startRule) {
        if (!(options.startRule in peg$startRuleFunctions)) {
          throw new Error(`Can't start parsing from rule "` + options.startRule + '".');
        }
        peg$startRuleFunction = peg$startRuleFunctions[options.startRule];
      }
      function text() {
        return input.substring(peg$savedPos, peg$currPos);
      }
      function offset() {
        return peg$savedPos;
      }
      function range() {
        return {
          source: peg$source,
          start: peg$savedPos,
          end: peg$currPos
        };
      }
      function location() {
        return peg$computeLocation(peg$savedPos, peg$currPos);
      }
      function expected(description, location2) {
        location2 = location2 !== void 0 ? location2 : peg$computeLocation(peg$savedPos, peg$currPos);
        throw peg$buildStructuredError(
          [peg$otherExpectation(description)],
          input.substring(peg$savedPos, peg$currPos),
          location2
        );
      }
      function error(message, location2) {
        location2 = location2 !== void 0 ? location2 : peg$computeLocation(peg$savedPos, peg$currPos);
        throw peg$buildSimpleError(message, location2);
      }
      function peg$getUnicode(pos = peg$currPos) {
        const cp = input.codePointAt(pos);
        if (cp === void 0) {
          return "";
        }
        return String.fromCodePoint(cp);
      }
      function peg$literalExpectation(text2, ignoreCase) {
        return { type: "literal", text: text2, ignoreCase };
      }
      function peg$classExpectation(parts, inverted, ignoreCase, unicode) {
        return { type: "class", parts, inverted, ignoreCase, unicode };
      }
      function peg$anyExpectation() {
        return { type: "any" };
      }
      function peg$endExpectation() {
        return { type: "end" };
      }
      function peg$otherExpectation(description) {
        return { type: "other", description };
      }
      function peg$computePosDetails(pos) {
        let details = peg$posDetailsCache[pos];
        let p;
        if (details) {
          return details;
        } else {
          if (pos >= peg$posDetailsCache.length) {
            p = peg$posDetailsCache.length - 1;
          } else {
            p = pos;
            while (!peg$posDetailsCache[--p]) {
            }
          }
          details = peg$posDetailsCache[p];
          details = {
            line: details.line,
            column: details.column
          };
          while (p < pos) {
            if (input.charCodeAt(p) === 10) {
              details.line++;
              details.column = 1;
            } else {
              details.column++;
            }
            p++;
          }
          peg$posDetailsCache[pos] = details;
          return details;
        }
      }
      function peg$computeLocation(startPos, endPos, offset2) {
        const startPosDetails = peg$computePosDetails(startPos);
        const endPosDetails = peg$computePosDetails(endPos);
        const res = {
          source: peg$source,
          start: {
            offset: startPos,
            line: startPosDetails.line,
            column: startPosDetails.column
          },
          end: {
            offset: endPos,
            line: endPosDetails.line,
            column: endPosDetails.column
          }
        };
        if (offset2 && peg$source && typeof peg$source.offset === "function") {
          res.start = peg$source.offset(res.start);
          res.end = peg$source.offset(res.end);
        }
        return res;
      }
      function peg$fail(expected2) {
        if (peg$currPos < peg$maxFailPos) {
          return;
        }
        if (peg$currPos > peg$maxFailPos) {
          peg$maxFailPos = peg$currPos;
          peg$maxFailExpected = [];
        }
        peg$maxFailExpected.push(expected2);
      }
      function peg$buildSimpleError(message, location2) {
        return new peg$SyntaxError(message, null, null, location2);
      }
      function peg$buildStructuredError(expected2, found, location2) {
        return new peg$SyntaxError(
          peg$SyntaxError.buildMessage(expected2, found),
          expected2,
          found,
          location2
        );
      }
      function peg$parsestart() {
        let s0, s1, s2, s3;
        s0 = peg$currPos;
        s1 = peg$parseBOM();
        if (s1 === peg$FAILED) {
          s1 = null;
        }
        s2 = [];
        s3 = peg$parseline();
        while (s3 !== peg$FAILED) {
          s2.push(s3);
          s3 = peg$parseline();
        }
        peg$savedPos = s0;
        s0 = peg$f0();
        return s0;
      }
      function peg$parseline() {
        let s0, s1, s2, s3, s4, s5, s6;
        s0 = peg$currPos;
        s1 = [];
        s2 = peg$parseS();
        while (s2 !== peg$FAILED) {
          s1.push(s2);
          s2 = peg$parseS();
        }
        s2 = peg$parseexpression();
        if (s2 !== peg$FAILED) {
          s3 = [];
          s4 = peg$parseS();
          while (s4 !== peg$FAILED) {
            s3.push(s4);
            s4 = peg$parseS();
          }
          s4 = peg$parsecomment();
          if (s4 === peg$FAILED) {
            s4 = null;
          }
          s5 = [];
          s6 = peg$parseNL();
          if (s6 !== peg$FAILED) {
            while (s6 !== peg$FAILED) {
              s5.push(s6);
              s6 = peg$parseNL();
            }
          } else {
            s5 = peg$FAILED;
          }
          if (s5 === peg$FAILED) {
            s5 = peg$parseEOF();
          }
          if (s5 !== peg$FAILED) {
            s1 = [s1, s2, s3, s4, s5];
            s0 = s1;
          } else {
            peg$currPos = s0;
            s0 = peg$FAILED;
          }
        } else {
          peg$currPos = s0;
          s0 = peg$FAILED;
        }
        if (s0 === peg$FAILED) {
          s0 = peg$currPos;
          s1 = [];
          s2 = peg$parseS();
          if (s2 !== peg$FAILED) {
            while (s2 !== peg$FAILED) {
              s1.push(s2);
              s2 = peg$parseS();
            }
          } else {
            s1 = peg$FAILED;
          }
          if (s1 !== peg$FAILED) {
            s2 = [];
            s3 = peg$parseNL();
            if (s3 !== peg$FAILED) {
              while (s3 !== peg$FAILED) {
                s2.push(s3);
                s3 = peg$parseNL();
              }
            } else {
              s2 = peg$FAILED;
            }
            if (s2 === peg$FAILED) {
              s2 = peg$parseEOF();
            }
            if (s2 !== peg$FAILED) {
              s1 = [s1, s2];
              s0 = s1;
            } else {
              peg$currPos = s0;
              s0 = peg$FAILED;
            }
          } else {
            peg$currPos = s0;
            s0 = peg$FAILED;
          }
          if (s0 === peg$FAILED) {
            s0 = peg$parseNL();
          }
        }
        return s0;
      }
      function peg$parseexpression() {
        let s0;
        s0 = peg$parsecomment();
        if (s0 === peg$FAILED) {
          s0 = peg$parsetable_or_array_path();
          if (s0 === peg$FAILED) {
            s0 = peg$parseassignment();
          }
        }
        return s0;
      }
      function peg$parsecomment() {
        let s0, s1, s2, s3;
        s0 = peg$currPos;
        if (input.charCodeAt(peg$currPos) === 35) {
          s1 = peg$c0;
          peg$currPos++;
        } else {
          s1 = peg$FAILED;
          if (peg$silentFails === 0) {
            peg$fail(peg$e0);
          }
        }
        if (s1 !== peg$FAILED) {
          s2 = [];
          s3 = input.charAt(peg$currPos);
          if (peg$r0.test(s3)) {
            peg$currPos++;
          } else {
            s3 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e1);
            }
          }
          while (s3 !== peg$FAILED) {
            s2.push(s3);
            s3 = input.charAt(peg$currPos);
            if (peg$r0.test(s3)) {
              peg$currPos++;
            } else {
              s3 = peg$FAILED;
              if (peg$silentFails === 0) {
                peg$fail(peg$e1);
              }
            }
          }
          s1 = [s1, s2];
          s0 = s1;
        } else {
          peg$currPos = s0;
          s0 = peg$FAILED;
        }
        return s0;
      }
      function peg$parsetable_or_array_path() {
        let s0, s1, s2, s3, s4, s5, s6, s7;
        s0 = peg$currPos;
        if (input.charCodeAt(peg$currPos) === 91) {
          s1 = peg$c1;
          peg$currPos++;
        } else {
          s1 = peg$FAILED;
          if (peg$silentFails === 0) {
            peg$fail(peg$e2);
          }
        }
        if (s1 !== peg$FAILED) {
          if (input.charCodeAt(peg$currPos) === 91) {
            s2 = peg$c1;
            peg$currPos++;
          } else {
            s2 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e2);
            }
          }
          if (s2 !== peg$FAILED) {
            s3 = [];
            s4 = peg$parseS();
            while (s4 !== peg$FAILED) {
              s3.push(s4);
              s4 = peg$parseS();
            }
            s4 = peg$parsetable_key();
            if (s4 !== peg$FAILED) {
              s5 = [];
              s6 = peg$parseS();
              while (s6 !== peg$FAILED) {
                s5.push(s6);
                s6 = peg$parseS();
              }
              if (input.charCodeAt(peg$currPos) === 93) {
                s6 = peg$c2;
                peg$currPos++;
              } else {
                s6 = peg$FAILED;
                if (peg$silentFails === 0) {
                  peg$fail(peg$e3);
                }
              }
              if (s6 !== peg$FAILED) {
                if (input.charCodeAt(peg$currPos) === 93) {
                  s7 = peg$c2;
                  peg$currPos++;
                } else {
                  s7 = peg$FAILED;
                  if (peg$silentFails === 0) {
                    peg$fail(peg$e3);
                  }
                }
                if (s7 !== peg$FAILED) {
                  peg$savedPos = s0;
                  s0 = peg$f1(s4);
                } else {
                  peg$currPos = s0;
                  s0 = peg$FAILED;
                }
              } else {
                peg$currPos = s0;
                s0 = peg$FAILED;
              }
            } else {
              peg$currPos = s0;
              s0 = peg$FAILED;
            }
          } else {
            peg$currPos = s0;
            s0 = peg$FAILED;
          }
        } else {
          peg$currPos = s0;
          s0 = peg$FAILED;
        }
        if (s0 === peg$FAILED) {
          s0 = peg$currPos;
          if (input.charCodeAt(peg$currPos) === 91) {
            s1 = peg$c1;
            peg$currPos++;
          } else {
            s1 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e2);
            }
          }
          if (s1 !== peg$FAILED) {
            s2 = [];
            s3 = peg$parseS();
            while (s3 !== peg$FAILED) {
              s2.push(s3);
              s3 = peg$parseS();
            }
            s3 = peg$parsetable_key();
            if (s3 !== peg$FAILED) {
              s4 = [];
              s5 = peg$parseS();
              while (s5 !== peg$FAILED) {
                s4.push(s5);
                s5 = peg$parseS();
              }
              if (input.charCodeAt(peg$currPos) === 93) {
                s5 = peg$c2;
                peg$currPos++;
              } else {
                s5 = peg$FAILED;
                if (peg$silentFails === 0) {
                  peg$fail(peg$e3);
                }
              }
              if (s5 !== peg$FAILED) {
                peg$savedPos = s0;
                s0 = peg$f2(s3);
              } else {
                peg$currPos = s0;
                s0 = peg$FAILED;
              }
            } else {
              peg$currPos = s0;
              s0 = peg$FAILED;
            }
          } else {
            peg$currPos = s0;
            s0 = peg$FAILED;
          }
        }
        return s0;
      }
      function peg$parsetable_key() {
        let s0, s1, s2;
        s0 = peg$currPos;
        s1 = [];
        s2 = peg$parsedot_ended_table_key_part();
        if (s2 !== peg$FAILED) {
          while (s2 !== peg$FAILED) {
            s1.push(s2);
            s2 = peg$parsedot_ended_table_key_part();
          }
        } else {
          s1 = peg$FAILED;
        }
        if (s1 !== peg$FAILED) {
          s2 = peg$parsetable_key_part();
          if (s2 !== peg$FAILED) {
            peg$savedPos = s0;
            s0 = peg$f3(s1, s2);
          } else {
            peg$currPos = s0;
            s0 = peg$FAILED;
          }
        } else {
          peg$currPos = s0;
          s0 = peg$FAILED;
        }
        if (s0 === peg$FAILED) {
          s0 = peg$currPos;
          s1 = peg$parsetable_key_part();
          if (s1 !== peg$FAILED) {
            peg$savedPos = s0;
            s1 = peg$f4(s1);
          }
          s0 = s1;
        }
        return s0;
      }
      function peg$parsetable_key_part() {
        let s0, s1, s2, s3, s4;
        s0 = peg$currPos;
        s1 = [];
        s2 = peg$parseS();
        while (s2 !== peg$FAILED) {
          s1.push(s2);
          s2 = peg$parseS();
        }
        s2 = peg$parsesimple_key();
        if (s2 !== peg$FAILED) {
          s3 = [];
          s4 = peg$parseS();
          while (s4 !== peg$FAILED) {
            s3.push(s4);
            s4 = peg$parseS();
          }
          peg$savedPos = s0;
          s0 = peg$f5(s2);
        } else {
          peg$currPos = s0;
          s0 = peg$FAILED;
        }
        return s0;
      }
      function peg$parsedot_ended_table_key_part() {
        let s0, s1, s2, s3, s4;
        s0 = peg$currPos;
        s1 = [];
        s2 = peg$parseS();
        while (s2 !== peg$FAILED) {
          s1.push(s2);
          s2 = peg$parseS();
        }
        s2 = peg$parsesimple_key();
        if (s2 !== peg$FAILED) {
          s3 = [];
          s4 = peg$parseS();
          while (s4 !== peg$FAILED) {
            s3.push(s4);
            s4 = peg$parseS();
          }
          if (input.charCodeAt(peg$currPos) === 46) {
            s4 = peg$c3;
            peg$currPos++;
          } else {
            s4 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e4);
            }
          }
          if (s4 !== peg$FAILED) {
            peg$savedPos = s0;
            s0 = peg$f6(s2);
          } else {
            peg$currPos = s0;
            s0 = peg$FAILED;
          }
        } else {
          peg$currPos = s0;
          s0 = peg$FAILED;
        }
        return s0;
      }
      function peg$parseassignment() {
        let s0, s1, s2, s3, s4, s5;
        s0 = peg$currPos;
        s1 = peg$parseinline_key();
        if (s1 !== peg$FAILED) {
          s2 = [];
          s3 = peg$parseS();
          while (s3 !== peg$FAILED) {
            s2.push(s3);
            s3 = peg$parseS();
          }
          if (input.charCodeAt(peg$currPos) === 61) {
            s3 = peg$c4;
            peg$currPos++;
          } else {
            s3 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e5);
            }
          }
          if (s3 !== peg$FAILED) {
            s4 = [];
            s5 = peg$parseS();
            while (s5 !== peg$FAILED) {
              s4.push(s5);
              s5 = peg$parseS();
            }
            s5 = peg$parsevalue();
            if (s5 !== peg$FAILED) {
              peg$savedPos = s0;
              s0 = peg$f7(s1, s5);
            } else {
              peg$currPos = s0;
              s0 = peg$FAILED;
            }
          } else {
            peg$currPos = s0;
            s0 = peg$FAILED;
          }
        } else {
          peg$currPos = s0;
          s0 = peg$FAILED;
        }
        return s0;
      }
      function peg$parsekey() {
        let s0, s1, s2;
        s0 = peg$currPos;
        s1 = [];
        s2 = peg$parseASCII_BASIC();
        if (s2 !== peg$FAILED) {
          while (s2 !== peg$FAILED) {
            s1.push(s2);
            s2 = peg$parseASCII_BASIC();
          }
        } else {
          s1 = peg$FAILED;
        }
        if (s1 !== peg$FAILED) {
          s0 = input.substring(s0, peg$currPos);
        } else {
          s0 = s1;
        }
        return s0;
      }
      function peg$parsequoted_key() {
        let s0, s1;
        s0 = peg$currPos;
        s1 = peg$parsedouble_quoted_single_line_string();
        if (s1 !== peg$FAILED) {
          peg$savedPos = s0;
          s1 = peg$f8(s1);
        }
        s0 = s1;
        if (s0 === peg$FAILED) {
          s0 = peg$currPos;
          s1 = peg$parsesingle_quoted_single_line_string();
          if (s1 !== peg$FAILED) {
            peg$savedPos = s0;
            s1 = peg$f9(s1);
          }
          s0 = s1;
        }
        return s0;
      }
      function peg$parsevalue() {
        let s0, s1, s2;
        s0 = peg$currPos;
        peg$savedPos = peg$currPos;
        s1 = peg$f10();
        if (s1) {
          s1 = void 0;
        } else {
          s1 = peg$FAILED;
        }
        if (s1 !== peg$FAILED) {
          s2 = peg$parsevalue_choice();
          if (s2 !== peg$FAILED) {
            peg$savedPos = s0;
            s0 = peg$f11(s2);
          } else {
            peg$currPos = s0;
            s0 = peg$FAILED;
          }
        } else {
          peg$currPos = s0;
          s0 = peg$FAILED;
        }
        return s0;
      }
      function peg$parsevalue_choice() {
        let s0, s1;
        s0 = peg$currPos;
        s1 = peg$parsevalue_body();
        if (s1 !== peg$FAILED) {
          peg$savedPos = s0;
          s1 = peg$f12(s1);
        }
        s0 = s1;
        if (s0 === peg$FAILED) {
          peg$savedPos = peg$currPos;
          s0 = peg$f13();
          if (s0) {
            s0 = void 0;
          } else {
            s0 = peg$FAILED;
          }
        }
        return s0;
      }
      function peg$parsevalue_body() {
        let s0;
        s0 = peg$parsestring();
        if (s0 === peg$FAILED) {
          s0 = peg$parsenumber_or_date();
          if (s0 === peg$FAILED) {
            s0 = peg$parseboolean();
            if (s0 === peg$FAILED) {
              s0 = peg$parsearray();
              if (s0 === peg$FAILED) {
                s0 = peg$parseinline_table();
              }
            }
          }
        }
        return s0;
      }
      function peg$parsenumber_or_date() {
        let s0, s1, s2;
        s0 = peg$currPos;
        s1 = input.charAt(peg$currPos);
        if (peg$r1.test(s1)) {
          peg$currPos++;
        } else {
          s1 = peg$FAILED;
          if (peg$silentFails === 0) {
            peg$fail(peg$e6);
          }
        }
        if (s1 === peg$FAILED) {
          s1 = null;
        }
        if (input.substr(peg$currPos, 3) === peg$c5) {
          s2 = peg$c5;
          peg$currPos += 3;
        } else {
          s2 = peg$FAILED;
          if (peg$silentFails === 0) {
            peg$fail(peg$e7);
          }
        }
        if (s2 !== peg$FAILED) {
          peg$savedPos = s0;
          s0 = peg$f14(s1);
        } else {
          peg$currPos = s0;
          s0 = peg$FAILED;
        }
        if (s0 === peg$FAILED) {
          s0 = peg$currPos;
          s1 = input.charAt(peg$currPos);
          if (peg$r1.test(s1)) {
            peg$currPos++;
          } else {
            s1 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e6);
            }
          }
          if (s1 === peg$FAILED) {
            s1 = null;
          }
          if (input.substr(peg$currPos, 3) === peg$c6) {
            s2 = peg$c6;
            peg$currPos += 3;
          } else {
            s2 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e8);
            }
          }
          if (s2 !== peg$FAILED) {
            peg$savedPos = s0;
            s0 = peg$f15(s1);
          } else {
            peg$currPos = s0;
            s0 = peg$FAILED;
          }
          if (s0 === peg$FAILED) {
            s0 = peg$parsedatetime();
            if (s0 === peg$FAILED) {
              s0 = peg$parsefloat();
              if (s0 === peg$FAILED) {
                s0 = peg$parseinteger();
              }
            }
          }
        }
        return s0;
      }
      function peg$parsestring() {
        let s0;
        s0 = peg$parsedouble_quoted_multiline_string();
        if (s0 === peg$FAILED) {
          s0 = peg$parsedouble_quoted_single_line_string();
          if (s0 === peg$FAILED) {
            s0 = peg$parsesingle_quoted_multiline_string();
            if (s0 === peg$FAILED) {
              s0 = peg$parsesingle_quoted_single_line_string();
            }
          }
        }
        return s0;
      }
      function peg$parsedouble_quoted_multiline_string() {
        let s0, s1, s2, s3, s4;
        s0 = peg$currPos;
        if (input.substr(peg$currPos, 3) === peg$c7) {
          s1 = peg$c7;
          peg$currPos += 3;
        } else {
          s1 = peg$FAILED;
          if (peg$silentFails === 0) {
            peg$fail(peg$e9);
          }
        }
        if (s1 !== peg$FAILED) {
          s2 = peg$parseNL();
          if (s2 === peg$FAILED) {
            s2 = null;
          }
          s3 = peg$parsemlb_body();
          if (input.substr(peg$currPos, 3) === peg$c7) {
            s4 = peg$c7;
            peg$currPos += 3;
          } else {
            s4 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e9);
            }
          }
          if (s4 !== peg$FAILED) {
            peg$savedPos = s0;
            s0 = peg$f16(s3);
          } else {
            peg$currPos = s0;
            s0 = peg$FAILED;
          }
        } else {
          peg$currPos = s0;
          s0 = peg$FAILED;
        }
        return s0;
      }
      function peg$parsedouble_quoted_single_line_string() {
        let s0, s1, s2, s3;
        s0 = peg$currPos;
        if (input.charCodeAt(peg$currPos) === 34) {
          s1 = peg$c8;
          peg$currPos++;
        } else {
          s1 = peg$FAILED;
          if (peg$silentFails === 0) {
            peg$fail(peg$e10);
          }
        }
        if (s1 !== peg$FAILED) {
          s2 = [];
          s3 = peg$parsestring_char();
          while (s3 !== peg$FAILED) {
            s2.push(s3);
            s3 = peg$parsestring_char();
          }
          if (input.charCodeAt(peg$currPos) === 34) {
            s3 = peg$c8;
            peg$currPos++;
          } else {
            s3 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e10);
            }
          }
          if (s3 !== peg$FAILED) {
            peg$savedPos = s0;
            s0 = peg$f17(s2);
          } else {
            peg$currPos = s0;
            s0 = peg$FAILED;
          }
        } else {
          peg$currPos = s0;
          s0 = peg$FAILED;
        }
        return s0;
      }
      function peg$parsesingle_quoted_multiline_string() {
        let s0, s1, s2, s3, s4;
        s0 = peg$currPos;
        if (input.substr(peg$currPos, 3) === peg$c9) {
          s1 = peg$c9;
          peg$currPos += 3;
        } else {
          s1 = peg$FAILED;
          if (peg$silentFails === 0) {
            peg$fail(peg$e11);
          }
        }
        if (s1 !== peg$FAILED) {
          s2 = peg$parseNL();
          if (s2 === peg$FAILED) {
            s2 = null;
          }
          s3 = peg$parsemll_body();
          if (input.substr(peg$currPos, 3) === peg$c9) {
            s4 = peg$c9;
            peg$currPos += 3;
          } else {
            s4 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e11);
            }
          }
          if (s4 !== peg$FAILED) {
            peg$savedPos = s0;
            s0 = peg$f18(s3);
          } else {
            peg$currPos = s0;
            s0 = peg$FAILED;
          }
        } else {
          peg$currPos = s0;
          s0 = peg$FAILED;
        }
        return s0;
      }
      function peg$parsesingle_quoted_single_line_string() {
        let s0, s1, s2, s3;
        s0 = peg$currPos;
        if (input.charCodeAt(peg$currPos) === 39) {
          s1 = peg$c10;
          peg$currPos++;
        } else {
          s1 = peg$FAILED;
          if (peg$silentFails === 0) {
            peg$fail(peg$e12);
          }
        }
        if (s1 !== peg$FAILED) {
          s2 = [];
          s3 = peg$parseliteral_char();
          while (s3 !== peg$FAILED) {
            s2.push(s3);
            s3 = peg$parseliteral_char();
          }
          if (input.charCodeAt(peg$currPos) === 39) {
            s3 = peg$c10;
            peg$currPos++;
          } else {
            s3 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e12);
            }
          }
          if (s3 !== peg$FAILED) {
            peg$savedPos = s0;
            s0 = peg$f19(s2);
          } else {
            peg$currPos = s0;
            s0 = peg$FAILED;
          }
        } else {
          peg$currPos = s0;
          s0 = peg$FAILED;
        }
        return s0;
      }
      function peg$parsemlb_body() {
        let s0, s1, s2, s3, s4, s5, s6;
        s0 = peg$currPos;
        s1 = [];
        s2 = peg$parsemlb_content();
        while (s2 !== peg$FAILED) {
          s1.push(s2);
          s2 = peg$parsemlb_content();
        }
        s2 = [];
        s3 = peg$currPos;
        s4 = peg$parsemlb_quotes();
        if (s4 !== peg$FAILED) {
          s5 = [];
          s6 = peg$parsemlb_content();
          if (s6 !== peg$FAILED) {
            while (s6 !== peg$FAILED) {
              s5.push(s6);
              s6 = peg$parsemlb_content();
            }
          } else {
            s5 = peg$FAILED;
          }
          if (s5 !== peg$FAILED) {
            s4 = [s4, s5];
            s3 = s4;
          } else {
            peg$currPos = s3;
            s3 = peg$FAILED;
          }
        } else {
          peg$currPos = s3;
          s3 = peg$FAILED;
        }
        while (s3 !== peg$FAILED) {
          s2.push(s3);
          s3 = peg$currPos;
          s4 = peg$parsemlb_quotes();
          if (s4 !== peg$FAILED) {
            s5 = [];
            s6 = peg$parsemlb_content();
            if (s6 !== peg$FAILED) {
              while (s6 !== peg$FAILED) {
                s5.push(s6);
                s6 = peg$parsemlb_content();
              }
            } else {
              s5 = peg$FAILED;
            }
            if (s5 !== peg$FAILED) {
              s4 = [s4, s5];
              s3 = s4;
            } else {
              peg$currPos = s3;
              s3 = peg$FAILED;
            }
          } else {
            peg$currPos = s3;
            s3 = peg$FAILED;
          }
        }
        s3 = peg$parsemlb_trailing();
        if (s3 === peg$FAILED) {
          s3 = null;
        }
        peg$savedPos = s0;
        s0 = peg$f20(s1, s2, s3);
        return s0;
      }
      function peg$parsemlb_content() {
        let s0, s1, s2;
        s0 = peg$parseESCAPED();
        if (s0 === peg$FAILED) {
          s0 = peg$parsemlb_escaped_newline();
          if (s0 === peg$FAILED) {
            s0 = peg$currPos;
            if (input.charCodeAt(peg$currPos) === 92) {
              s1 = peg$c11;
              peg$currPos++;
            } else {
              s1 = peg$FAILED;
              if (peg$silentFails === 0) {
                peg$fail(peg$e13);
              }
            }
            if (s1 !== peg$FAILED) {
              if (input.length > peg$currPos) {
                s2 = input.charAt(peg$currPos);
                peg$currPos++;
              } else {
                s2 = peg$FAILED;
                if (peg$silentFails === 0) {
                  peg$fail(peg$e14);
                }
              }
              if (s2 !== peg$FAILED) {
                peg$savedPos = s0;
                s0 = peg$f21();
              } else {
                peg$currPos = s0;
                s0 = peg$FAILED;
              }
            } else {
              peg$currPos = s0;
              s0 = peg$FAILED;
            }
            if (s0 === peg$FAILED) {
              s0 = peg$currPos;
              if (input.substr(peg$currPos, 2) === peg$c12) {
                s1 = peg$c12;
                peg$currPos += 2;
              } else {
                s1 = peg$FAILED;
                if (peg$silentFails === 0) {
                  peg$fail(peg$e15);
                }
              }
              if (s1 !== peg$FAILED) {
                peg$savedPos = s0;
                s1 = peg$f22();
              }
              s0 = s1;
              if (s0 === peg$FAILED) {
                s0 = peg$currPos;
                s1 = [];
                s2 = input.charAt(peg$currPos);
                if (peg$r2.test(s2)) {
                  peg$currPos++;
                } else {
                  s2 = peg$FAILED;
                  if (peg$silentFails === 0) {
                    peg$fail(peg$e16);
                  }
                }
                if (s2 !== peg$FAILED) {
                  while (s2 !== peg$FAILED) {
                    s1.push(s2);
                    s2 = input.charAt(peg$currPos);
                    if (peg$r2.test(s2)) {
                      peg$currPos++;
                    } else {
                      s2 = peg$FAILED;
                      if (peg$silentFails === 0) {
                        peg$fail(peg$e16);
                      }
                    }
                  }
                } else {
                  s1 = peg$FAILED;
                }
                if (s1 !== peg$FAILED) {
                  s0 = input.substring(s0, peg$currPos);
                } else {
                  s0 = s1;
                }
              }
            }
          }
        }
        return s0;
      }
      function peg$parsemlb_escaped_newline() {
        let s0, s1, s2, s3, s4, s5;
        s0 = peg$currPos;
        if (input.charCodeAt(peg$currPos) === 92) {
          s1 = peg$c11;
          peg$currPos++;
        } else {
          s1 = peg$FAILED;
          if (peg$silentFails === 0) {
            peg$fail(peg$e13);
          }
        }
        if (s1 !== peg$FAILED) {
          s2 = [];
          s3 = peg$parseS();
          while (s3 !== peg$FAILED) {
            s2.push(s3);
            s3 = peg$parseS();
          }
          s3 = peg$parseNL();
          if (s3 !== peg$FAILED) {
            s4 = [];
            s5 = peg$parseNLS();
            while (s5 !== peg$FAILED) {
              s4.push(s5);
              s5 = peg$parseNLS();
            }
            peg$savedPos = s0;
            s0 = peg$f23();
          } else {
            peg$currPos = s0;
            s0 = peg$FAILED;
          }
        } else {
          peg$currPos = s0;
          s0 = peg$FAILED;
        }
        return s0;
      }
      function peg$parsemlb_quotes() {
        let s0, s1, s2, s3;
        s0 = peg$currPos;
        if (input.substr(peg$currPos, 2) === peg$c13) {
          s1 = peg$c13;
          peg$currPos += 2;
        } else {
          s1 = peg$FAILED;
          if (peg$silentFails === 0) {
            peg$fail(peg$e17);
          }
        }
        if (s1 !== peg$FAILED) {
          s2 = peg$currPos;
          peg$silentFails++;
          if (input.charCodeAt(peg$currPos) === 34) {
            s3 = peg$c8;
            peg$currPos++;
          } else {
            s3 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e10);
            }
          }
          peg$silentFails--;
          if (s3 === peg$FAILED) {
            s2 = void 0;
          } else {
            peg$currPos = s2;
            s2 = peg$FAILED;
          }
          if (s2 !== peg$FAILED) {
            peg$savedPos = s0;
            s0 = peg$f24();
          } else {
            peg$currPos = s0;
            s0 = peg$FAILED;
          }
        } else {
          peg$currPos = s0;
          s0 = peg$FAILED;
        }
        if (s0 === peg$FAILED) {
          s0 = peg$currPos;
          if (input.charCodeAt(peg$currPos) === 34) {
            s1 = peg$c8;
            peg$currPos++;
          } else {
            s1 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e10);
            }
          }
          if (s1 !== peg$FAILED) {
            s2 = peg$currPos;
            peg$silentFails++;
            if (input.charCodeAt(peg$currPos) === 34) {
              s3 = peg$c8;
              peg$currPos++;
            } else {
              s3 = peg$FAILED;
              if (peg$silentFails === 0) {
                peg$fail(peg$e10);
              }
            }
            peg$silentFails--;
            if (s3 === peg$FAILED) {
              s2 = void 0;
            } else {
              peg$currPos = s2;
              s2 = peg$FAILED;
            }
            if (s2 !== peg$FAILED) {
              peg$savedPos = s0;
              s0 = peg$f25();
            } else {
              peg$currPos = s0;
              s0 = peg$FAILED;
            }
          } else {
            peg$currPos = s0;
            s0 = peg$FAILED;
          }
        }
        return s0;
      }
      function peg$parsemlb_trailing() {
        let s0, s1, s2, s3;
        s0 = peg$currPos;
        if (input.substr(peg$currPos, 2) === peg$c13) {
          s1 = peg$c13;
          peg$currPos += 2;
        } else {
          s1 = peg$FAILED;
          if (peg$silentFails === 0) {
            peg$fail(peg$e17);
          }
        }
        if (s1 !== peg$FAILED) {
          s2 = peg$currPos;
          peg$silentFails++;
          if (input.substr(peg$currPos, 3) === peg$c7) {
            s3 = peg$c7;
            peg$currPos += 3;
          } else {
            s3 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e9);
            }
          }
          peg$silentFails--;
          if (s3 !== peg$FAILED) {
            peg$currPos = s2;
            s2 = void 0;
          } else {
            s2 = peg$FAILED;
          }
          if (s2 !== peg$FAILED) {
            peg$savedPos = s0;
            s0 = peg$f26();
          } else {
            peg$currPos = s0;
            s0 = peg$FAILED;
          }
        } else {
          peg$currPos = s0;
          s0 = peg$FAILED;
        }
        if (s0 === peg$FAILED) {
          s0 = peg$currPos;
          if (input.charCodeAt(peg$currPos) === 34) {
            s1 = peg$c8;
            peg$currPos++;
          } else {
            s1 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e10);
            }
          }
          if (s1 !== peg$FAILED) {
            s2 = peg$currPos;
            peg$silentFails++;
            if (input.substr(peg$currPos, 3) === peg$c7) {
              s3 = peg$c7;
              peg$currPos += 3;
            } else {
              s3 = peg$FAILED;
              if (peg$silentFails === 0) {
                peg$fail(peg$e9);
              }
            }
            peg$silentFails--;
            if (s3 !== peg$FAILED) {
              peg$currPos = s2;
              s2 = void 0;
            } else {
              s2 = peg$FAILED;
            }
            if (s2 !== peg$FAILED) {
              peg$savedPos = s0;
              s0 = peg$f27();
            } else {
              peg$currPos = s0;
              s0 = peg$FAILED;
            }
          } else {
            peg$currPos = s0;
            s0 = peg$FAILED;
          }
        }
        return s0;
      }
      function peg$parsemll_body() {
        let s0, s1, s2, s3, s4, s5, s6;
        s0 = peg$currPos;
        s1 = [];
        s2 = peg$parsemll_content();
        while (s2 !== peg$FAILED) {
          s1.push(s2);
          s2 = peg$parsemll_content();
        }
        s2 = [];
        s3 = peg$currPos;
        s4 = peg$parsemll_quotes();
        if (s4 !== peg$FAILED) {
          s5 = [];
          s6 = peg$parsemll_content();
          if (s6 !== peg$FAILED) {
            while (s6 !== peg$FAILED) {
              s5.push(s6);
              s6 = peg$parsemll_content();
            }
          } else {
            s5 = peg$FAILED;
          }
          if (s5 !== peg$FAILED) {
            s4 = [s4, s5];
            s3 = s4;
          } else {
            peg$currPos = s3;
            s3 = peg$FAILED;
          }
        } else {
          peg$currPos = s3;
          s3 = peg$FAILED;
        }
        while (s3 !== peg$FAILED) {
          s2.push(s3);
          s3 = peg$currPos;
          s4 = peg$parsemll_quotes();
          if (s4 !== peg$FAILED) {
            s5 = [];
            s6 = peg$parsemll_content();
            if (s6 !== peg$FAILED) {
              while (s6 !== peg$FAILED) {
                s5.push(s6);
                s6 = peg$parsemll_content();
              }
            } else {
              s5 = peg$FAILED;
            }
            if (s5 !== peg$FAILED) {
              s4 = [s4, s5];
              s3 = s4;
            } else {
              peg$currPos = s3;
              s3 = peg$FAILED;
            }
          } else {
            peg$currPos = s3;
            s3 = peg$FAILED;
          }
        }
        s3 = peg$parsemll_trailing();
        if (s3 === peg$FAILED) {
          s3 = null;
        }
        peg$savedPos = s0;
        s0 = peg$f28(s1, s2, s3);
        return s0;
      }
      function peg$parsemll_content() {
        let s0, s1, s2;
        s0 = peg$currPos;
        if (input.substr(peg$currPos, 2) === peg$c12) {
          s1 = peg$c12;
          peg$currPos += 2;
        } else {
          s1 = peg$FAILED;
          if (peg$silentFails === 0) {
            peg$fail(peg$e15);
          }
        }
        if (s1 !== peg$FAILED) {
          peg$savedPos = s0;
          s1 = peg$f29();
        }
        s0 = s1;
        if (s0 === peg$FAILED) {
          s0 = peg$currPos;
          s1 = [];
          s2 = input.charAt(peg$currPos);
          if (peg$r3.test(s2)) {
            peg$currPos++;
          } else {
            s2 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e18);
            }
          }
          if (s2 !== peg$FAILED) {
            while (s2 !== peg$FAILED) {
              s1.push(s2);
              s2 = input.charAt(peg$currPos);
              if (peg$r3.test(s2)) {
                peg$currPos++;
              } else {
                s2 = peg$FAILED;
                if (peg$silentFails === 0) {
                  peg$fail(peg$e18);
                }
              }
            }
          } else {
            s1 = peg$FAILED;
          }
          if (s1 !== peg$FAILED) {
            s0 = input.substring(s0, peg$currPos);
          } else {
            s0 = s1;
          }
        }
        return s0;
      }
      function peg$parsemll_quotes() {
        let s0, s1, s2, s3;
        s0 = peg$currPos;
        if (input.substr(peg$currPos, 2) === peg$c14) {
          s1 = peg$c14;
          peg$currPos += 2;
        } else {
          s1 = peg$FAILED;
          if (peg$silentFails === 0) {
            peg$fail(peg$e19);
          }
        }
        if (s1 !== peg$FAILED) {
          s2 = peg$currPos;
          peg$silentFails++;
          if (input.charCodeAt(peg$currPos) === 39) {
            s3 = peg$c10;
            peg$currPos++;
          } else {
            s3 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e12);
            }
          }
          peg$silentFails--;
          if (s3 === peg$FAILED) {
            s2 = void 0;
          } else {
            peg$currPos = s2;
            s2 = peg$FAILED;
          }
          if (s2 !== peg$FAILED) {
            peg$savedPos = s0;
            s0 = peg$f30();
          } else {
            peg$currPos = s0;
            s0 = peg$FAILED;
          }
        } else {
          peg$currPos = s0;
          s0 = peg$FAILED;
        }
        if (s0 === peg$FAILED) {
          s0 = peg$currPos;
          if (input.charCodeAt(peg$currPos) === 39) {
            s1 = peg$c10;
            peg$currPos++;
          } else {
            s1 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e12);
            }
          }
          if (s1 !== peg$FAILED) {
            s2 = peg$currPos;
            peg$silentFails++;
            if (input.charCodeAt(peg$currPos) === 39) {
              s3 = peg$c10;
              peg$currPos++;
            } else {
              s3 = peg$FAILED;
              if (peg$silentFails === 0) {
                peg$fail(peg$e12);
              }
            }
            peg$silentFails--;
            if (s3 === peg$FAILED) {
              s2 = void 0;
            } else {
              peg$currPos = s2;
              s2 = peg$FAILED;
            }
            if (s2 !== peg$FAILED) {
              peg$savedPos = s0;
              s0 = peg$f31();
            } else {
              peg$currPos = s0;
              s0 = peg$FAILED;
            }
          } else {
            peg$currPos = s0;
            s0 = peg$FAILED;
          }
        }
        return s0;
      }
      function peg$parsemll_trailing() {
        let s0, s1, s2, s3;
        s0 = peg$currPos;
        if (input.substr(peg$currPos, 2) === peg$c14) {
          s1 = peg$c14;
          peg$currPos += 2;
        } else {
          s1 = peg$FAILED;
          if (peg$silentFails === 0) {
            peg$fail(peg$e19);
          }
        }
        if (s1 !== peg$FAILED) {
          s2 = peg$currPos;
          peg$silentFails++;
          if (input.substr(peg$currPos, 3) === peg$c9) {
            s3 = peg$c9;
            peg$currPos += 3;
          } else {
            s3 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e11);
            }
          }
          peg$silentFails--;
          if (s3 !== peg$FAILED) {
            peg$currPos = s2;
            s2 = void 0;
          } else {
            s2 = peg$FAILED;
          }
          if (s2 !== peg$FAILED) {
            peg$savedPos = s0;
            s0 = peg$f32();
          } else {
            peg$currPos = s0;
            s0 = peg$FAILED;
          }
        } else {
          peg$currPos = s0;
          s0 = peg$FAILED;
        }
        if (s0 === peg$FAILED) {
          s0 = peg$currPos;
          if (input.charCodeAt(peg$currPos) === 39) {
            s1 = peg$c10;
            peg$currPos++;
          } else {
            s1 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e12);
            }
          }
          if (s1 !== peg$FAILED) {
            s2 = peg$currPos;
            peg$silentFails++;
            if (input.substr(peg$currPos, 3) === peg$c9) {
              s3 = peg$c9;
              peg$currPos += 3;
            } else {
              s3 = peg$FAILED;
              if (peg$silentFails === 0) {
                peg$fail(peg$e11);
              }
            }
            peg$silentFails--;
            if (s3 !== peg$FAILED) {
              peg$currPos = s2;
              s2 = void 0;
            } else {
              s2 = peg$FAILED;
            }
            if (s2 !== peg$FAILED) {
              peg$savedPos = s0;
              s0 = peg$f33();
            } else {
              peg$currPos = s0;
              s0 = peg$FAILED;
            }
          } else {
            peg$currPos = s0;
            s0 = peg$FAILED;
          }
        }
        return s0;
      }
      function peg$parsestring_char() {
        let s0, s1, s2;
        s0 = peg$parseESCAPED();
        if (s0 === peg$FAILED) {
          s0 = peg$currPos;
          if (input.charCodeAt(peg$currPos) === 92) {
            s1 = peg$c11;
            peg$currPos++;
          } else {
            s1 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e13);
            }
          }
          if (s1 !== peg$FAILED) {
            if (input.length > peg$currPos) {
              s2 = input.charAt(peg$currPos);
              peg$currPos++;
            } else {
              s2 = peg$FAILED;
              if (peg$silentFails === 0) {
                peg$fail(peg$e14);
              }
            }
            if (s2 !== peg$FAILED) {
              peg$savedPos = s0;
              s0 = peg$f34();
            } else {
              peg$currPos = s0;
              s0 = peg$FAILED;
            }
          } else {
            peg$currPos = s0;
            s0 = peg$FAILED;
          }
          if (s0 === peg$FAILED) {
            s0 = peg$currPos;
            s1 = [];
            s2 = input.charAt(peg$currPos);
            if (peg$r4.test(s2)) {
              peg$currPos++;
            } else {
              s2 = peg$FAILED;
              if (peg$silentFails === 0) {
                peg$fail(peg$e20);
              }
            }
            if (s2 !== peg$FAILED) {
              while (s2 !== peg$FAILED) {
                s1.push(s2);
                s2 = input.charAt(peg$currPos);
                if (peg$r4.test(s2)) {
                  peg$currPos++;
                } else {
                  s2 = peg$FAILED;
                  if (peg$silentFails === 0) {
                    peg$fail(peg$e20);
                  }
                }
              }
            } else {
              s1 = peg$FAILED;
            }
            if (s1 !== peg$FAILED) {
              s0 = input.substring(s0, peg$currPos);
            } else {
              s0 = s1;
            }
          }
        }
        return s0;
      }
      function peg$parseliteral_char() {
        let s0, s1, s2;
        s0 = peg$currPos;
        s1 = [];
        s2 = input.charAt(peg$currPos);
        if (peg$r5.test(s2)) {
          peg$currPos++;
        } else {
          s2 = peg$FAILED;
          if (peg$silentFails === 0) {
            peg$fail(peg$e21);
          }
        }
        if (s2 !== peg$FAILED) {
          while (s2 !== peg$FAILED) {
            s1.push(s2);
            s2 = input.charAt(peg$currPos);
            if (peg$r5.test(s2)) {
              peg$currPos++;
            } else {
              s2 = peg$FAILED;
              if (peg$silentFails === 0) {
                peg$fail(peg$e21);
              }
            }
          }
        } else {
          s1 = peg$FAILED;
        }
        if (s1 !== peg$FAILED) {
          s0 = input.substring(s0, peg$currPos);
        } else {
          s0 = s1;
        }
        return s0;
      }
      function peg$parsefloat() {
        let s0, s1, s2, s3;
        s0 = peg$currPos;
        s1 = peg$parsefloat_or_int_text();
        if (s1 !== peg$FAILED) {
          s2 = input.charAt(peg$currPos);
          if (peg$r6.test(s2)) {
            peg$currPos++;
          } else {
            s2 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e22);
            }
          }
          if (s2 !== peg$FAILED) {
            s3 = peg$parsefloat_exp_text();
            if (s3 !== peg$FAILED) {
              peg$savedPos = s0;
              s0 = peg$f35(s1, s3);
            } else {
              peg$currPos = s0;
              s0 = peg$FAILED;
            }
          } else {
            peg$currPos = s0;
            s0 = peg$FAILED;
          }
        } else {
          peg$currPos = s0;
          s0 = peg$FAILED;
        }
        if (s0 === peg$FAILED) {
          s0 = peg$currPos;
          s1 = peg$parsefloat_text();
          if (s1 !== peg$FAILED) {
            peg$savedPos = s0;
            s1 = peg$f36(s1);
          }
          s0 = s1;
        }
        return s0;
      }
      function peg$parsefloat_text() {
        let s0, s1, s2, s3, s4, s5;
        s0 = peg$currPos;
        s1 = input.charAt(peg$currPos);
        if (peg$r1.test(s1)) {
          peg$currPos++;
        } else {
          s1 = peg$FAILED;
          if (peg$silentFails === 0) {
            peg$fail(peg$e6);
          }
        }
        if (s1 === peg$FAILED) {
          s1 = null;
        }
        s2 = peg$parseFLOAT_DEC_INT();
        if (s2 !== peg$FAILED) {
          if (input.charCodeAt(peg$currPos) === 46) {
            s3 = peg$c3;
            peg$currPos++;
          } else {
            s3 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e4);
            }
          }
          if (s3 !== peg$FAILED) {
            s4 = peg$currPos;
            s5 = peg$parseDEC_DIGIT_SEQ();
            if (s5 !== peg$FAILED) {
              s4 = input.substring(s4, peg$currPos);
            } else {
              s4 = s5;
            }
            if (s4 !== peg$FAILED) {
              peg$savedPos = s0;
              s0 = peg$f37(s1, s2, s4);
            } else {
              peg$currPos = s0;
              s0 = peg$FAILED;
            }
          } else {
            peg$currPos = s0;
            s0 = peg$FAILED;
          }
        } else {
          peg$currPos = s0;
          s0 = peg$FAILED;
        }
        return s0;
      }
      function peg$parsefloat_or_int_text() {
        let s0, s1, s2, s3, s4, s5;
        s0 = peg$currPos;
        s1 = input.charAt(peg$currPos);
        if (peg$r1.test(s1)) {
          peg$currPos++;
        } else {
          s1 = peg$FAILED;
          if (peg$silentFails === 0) {
            peg$fail(peg$e6);
          }
        }
        if (s1 === peg$FAILED) {
          s1 = null;
        }
        s2 = peg$parseFLOAT_DEC_INT();
        if (s2 !== peg$FAILED) {
          if (input.charCodeAt(peg$currPos) === 46) {
            s3 = peg$c3;
            peg$currPos++;
          } else {
            s3 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e4);
            }
          }
          if (s3 !== peg$FAILED) {
            s4 = peg$currPos;
            s5 = peg$parseDEC_DIGIT_SEQ();
            if (s5 !== peg$FAILED) {
              s4 = input.substring(s4, peg$currPos);
            } else {
              s4 = s5;
            }
            if (s4 !== peg$FAILED) {
              peg$savedPos = s0;
              s0 = peg$f38(s1, s2, s4);
            } else {
              peg$currPos = s0;
              s0 = peg$FAILED;
            }
          } else {
            peg$currPos = s0;
            s0 = peg$FAILED;
          }
        } else {
          peg$currPos = s0;
          s0 = peg$FAILED;
        }
        if (s0 === peg$FAILED) {
          s0 = peg$currPos;
          s1 = input.charAt(peg$currPos);
          if (peg$r1.test(s1)) {
            peg$currPos++;
          } else {
            s1 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e6);
            }
          }
          if (s1 === peg$FAILED) {
            s1 = null;
          }
          s2 = peg$parseFLOAT_DEC_INT();
          if (s2 !== peg$FAILED) {
            peg$savedPos = s0;
            s0 = peg$f39(s1, s2);
          } else {
            peg$currPos = s0;
            s0 = peg$FAILED;
          }
        }
        return s0;
      }
      function peg$parseFLOAT_DEC_INT() {
        let s0, s1;
        s0 = peg$currPos;
        if (input.charCodeAt(peg$currPos) === 48) {
          s1 = peg$c15;
          peg$currPos++;
        } else {
          s1 = peg$FAILED;
          if (peg$silentFails === 0) {
            peg$fail(peg$e23);
          }
        }
        if (s1 !== peg$FAILED) {
          peg$savedPos = s0;
          s1 = peg$f40();
        }
        s0 = s1;
        if (s0 === peg$FAILED) {
          s0 = peg$currPos;
          s1 = peg$parseDEC_INT_NOZERO_SEQ();
          if (s1 !== peg$FAILED) {
            s0 = input.substring(s0, peg$currPos);
          } else {
            s0 = s1;
          }
        }
        return s0;
      }
      function peg$parsefloat_exp_text() {
        let s0, s1, s2, s3;
        s0 = peg$currPos;
        s1 = input.charAt(peg$currPos);
        if (peg$r1.test(s1)) {
          peg$currPos++;
        } else {
          s1 = peg$FAILED;
          if (peg$silentFails === 0) {
            peg$fail(peg$e6);
          }
        }
        if (s1 === peg$FAILED) {
          s1 = null;
        }
        s2 = peg$currPos;
        s3 = peg$parseDEC_DIGIT_SEQ();
        if (s3 !== peg$FAILED) {
          s2 = input.substring(s2, peg$currPos);
        } else {
          s2 = s3;
        }
        if (s2 !== peg$FAILED) {
          peg$savedPos = s0;
          s0 = peg$f41(s1, s2);
        } else {
          peg$currPos = s0;
          s0 = peg$FAILED;
        }
        return s0;
      }
      function peg$parseinteger() {
        let s0, s1, s2, s3;
        s0 = peg$currPos;
        if (input.substr(peg$currPos, 2) === peg$c16) {
          s1 = peg$c16;
          peg$currPos += 2;
        } else {
          s1 = peg$FAILED;
          if (peg$silentFails === 0) {
            peg$fail(peg$e24);
          }
        }
        if (s1 !== peg$FAILED) {
          s2 = peg$currPos;
          s3 = peg$parseHEX_DIGIT_SEQ();
          if (s3 !== peg$FAILED) {
            s2 = input.substring(s2, peg$currPos);
          } else {
            s2 = s3;
          }
          if (s2 !== peg$FAILED) {
            peg$savedPos = s0;
            s0 = peg$f42(s2);
          } else {
            peg$currPos = s0;
            s0 = peg$FAILED;
          }
        } else {
          peg$currPos = s0;
          s0 = peg$FAILED;
        }
        if (s0 === peg$FAILED) {
          s0 = peg$currPos;
          if (input.substr(peg$currPos, 2) === peg$c17) {
            s1 = peg$c17;
            peg$currPos += 2;
          } else {
            s1 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e25);
            }
          }
          if (s1 !== peg$FAILED) {
            s2 = peg$currPos;
            s3 = peg$parseOCT_DIGIT_SEQ();
            if (s3 !== peg$FAILED) {
              s2 = input.substring(s2, peg$currPos);
            } else {
              s2 = s3;
            }
            if (s2 !== peg$FAILED) {
              peg$savedPos = s0;
              s0 = peg$f43(s2);
            } else {
              peg$currPos = s0;
              s0 = peg$FAILED;
            }
          } else {
            peg$currPos = s0;
            s0 = peg$FAILED;
          }
          if (s0 === peg$FAILED) {
            s0 = peg$currPos;
            if (input.substr(peg$currPos, 2) === peg$c18) {
              s1 = peg$c18;
              peg$currPos += 2;
            } else {
              s1 = peg$FAILED;
              if (peg$silentFails === 0) {
                peg$fail(peg$e26);
              }
            }
            if (s1 !== peg$FAILED) {
              s2 = peg$currPos;
              s3 = peg$parseBIN_DIGIT_SEQ();
              if (s3 !== peg$FAILED) {
                s2 = input.substring(s2, peg$currPos);
              } else {
                s2 = s3;
              }
              if (s2 !== peg$FAILED) {
                peg$savedPos = s0;
                s0 = peg$f44(s2);
              } else {
                peg$currPos = s0;
                s0 = peg$FAILED;
              }
            } else {
              peg$currPos = s0;
              s0 = peg$FAILED;
            }
            if (s0 === peg$FAILED) {
              s0 = peg$currPos;
              s1 = peg$parsedec_integer_text();
              if (s1 !== peg$FAILED) {
                peg$savedPos = s0;
                s1 = peg$f45(s1);
              }
              s0 = s1;
            }
          }
        }
        return s0;
      }
      function peg$parsedec_integer_text() {
        let s0, s1, s2, s3, s4, s5;
        s0 = peg$currPos;
        s1 = input.charAt(peg$currPos);
        if (peg$r1.test(s1)) {
          peg$currPos++;
        } else {
          s1 = peg$FAILED;
          if (peg$silentFails === 0) {
            peg$fail(peg$e6);
          }
        }
        if (s1 === peg$FAILED) {
          s1 = null;
        }
        if (input.charCodeAt(peg$currPos) === 48) {
          s2 = peg$c15;
          peg$currPos++;
        } else {
          s2 = peg$FAILED;
          if (peg$silentFails === 0) {
            peg$fail(peg$e23);
          }
        }
        if (s2 !== peg$FAILED) {
          s3 = peg$currPos;
          peg$silentFails++;
          s4 = input.charAt(peg$currPos);
          if (peg$r7.test(s4)) {
            peg$currPos++;
          } else {
            s4 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e27);
            }
          }
          peg$silentFails--;
          if (s4 === peg$FAILED) {
            s3 = void 0;
          } else {
            peg$currPos = s3;
            s3 = peg$FAILED;
          }
          if (s3 !== peg$FAILED) {
            s4 = peg$currPos;
            peg$silentFails++;
            if (input.charCodeAt(peg$currPos) === 46) {
              s5 = peg$c3;
              peg$currPos++;
            } else {
              s5 = peg$FAILED;
              if (peg$silentFails === 0) {
                peg$fail(peg$e4);
              }
            }
            peg$silentFails--;
            if (s5 === peg$FAILED) {
              s4 = void 0;
            } else {
              peg$currPos = s4;
              s4 = peg$FAILED;
            }
            if (s4 !== peg$FAILED) {
              peg$savedPos = s0;
              s0 = peg$f46(s1);
            } else {
              peg$currPos = s0;
              s0 = peg$FAILED;
            }
          } else {
            peg$currPos = s0;
            s0 = peg$FAILED;
          }
        } else {
          peg$currPos = s0;
          s0 = peg$FAILED;
        }
        if (s0 === peg$FAILED) {
          s0 = peg$currPos;
          s1 = input.charAt(peg$currPos);
          if (peg$r1.test(s1)) {
            peg$currPos++;
          } else {
            s1 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e6);
            }
          }
          if (s1 === peg$FAILED) {
            s1 = null;
          }
          s2 = peg$currPos;
          s3 = peg$parseDEC_INT_NOZERO_SEQ();
          if (s3 !== peg$FAILED) {
            s2 = input.substring(s2, peg$currPos);
          } else {
            s2 = s3;
          }
          if (s2 !== peg$FAILED) {
            s3 = peg$currPos;
            peg$silentFails++;
            if (input.charCodeAt(peg$currPos) === 46) {
              s4 = peg$c3;
              peg$currPos++;
            } else {
              s4 = peg$FAILED;
              if (peg$silentFails === 0) {
                peg$fail(peg$e4);
              }
            }
            peg$silentFails--;
            if (s4 === peg$FAILED) {
              s3 = void 0;
            } else {
              peg$currPos = s3;
              s3 = peg$FAILED;
            }
            if (s3 !== peg$FAILED) {
              peg$savedPos = s0;
              s0 = peg$f47(s1, s2);
            } else {
              peg$currPos = s0;
              s0 = peg$FAILED;
            }
          } else {
            peg$currPos = s0;
            s0 = peg$FAILED;
          }
        }
        return s0;
      }
      function peg$parseDEC_INT_NOZERO_SEQ() {
        let s0, s1, s2, s3, s4, s5;
        s0 = peg$currPos;
        s1 = input.charAt(peg$currPos);
        if (peg$r8.test(s1)) {
          peg$currPos++;
        } else {
          s1 = peg$FAILED;
          if (peg$silentFails === 0) {
            peg$fail(peg$e28);
          }
        }
        if (s1 !== peg$FAILED) {
          s2 = [];
          s3 = peg$currPos;
          s4 = input.charAt(peg$currPos);
          if (peg$r9.test(s4)) {
            peg$currPos++;
          } else {
            s4 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e29);
            }
          }
          if (s4 === peg$FAILED) {
            s4 = null;
          }
          s5 = input.charAt(peg$currPos);
          if (peg$r10.test(s5)) {
            peg$currPos++;
          } else {
            s5 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e30);
            }
          }
          if (s5 !== peg$FAILED) {
            s4 = [s4, s5];
            s3 = s4;
          } else {
            peg$currPos = s3;
            s3 = peg$FAILED;
          }
          while (s3 !== peg$FAILED) {
            s2.push(s3);
            s3 = peg$currPos;
            s4 = input.charAt(peg$currPos);
            if (peg$r9.test(s4)) {
              peg$currPos++;
            } else {
              s4 = peg$FAILED;
              if (peg$silentFails === 0) {
                peg$fail(peg$e29);
              }
            }
            if (s4 === peg$FAILED) {
              s4 = null;
            }
            s5 = input.charAt(peg$currPos);
            if (peg$r10.test(s5)) {
              peg$currPos++;
            } else {
              s5 = peg$FAILED;
              if (peg$silentFails === 0) {
                peg$fail(peg$e30);
              }
            }
            if (s5 !== peg$FAILED) {
              s4 = [s4, s5];
              s3 = s4;
            } else {
              peg$currPos = s3;
              s3 = peg$FAILED;
            }
          }
          s1 = [s1, s2];
          s0 = s1;
        } else {
          peg$currPos = s0;
          s0 = peg$FAILED;
        }
        return s0;
      }
      function peg$parseDEC_DIGIT_SEQ() {
        let s0, s1, s2, s3, s4, s5;
        s0 = peg$currPos;
        s1 = input.charAt(peg$currPos);
        if (peg$r10.test(s1)) {
          peg$currPos++;
        } else {
          s1 = peg$FAILED;
          if (peg$silentFails === 0) {
            peg$fail(peg$e30);
          }
        }
        if (s1 !== peg$FAILED) {
          s2 = [];
          s3 = peg$currPos;
          s4 = input.charAt(peg$currPos);
          if (peg$r9.test(s4)) {
            peg$currPos++;
          } else {
            s4 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e29);
            }
          }
          if (s4 === peg$FAILED) {
            s4 = null;
          }
          s5 = input.charAt(peg$currPos);
          if (peg$r10.test(s5)) {
            peg$currPos++;
          } else {
            s5 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e30);
            }
          }
          if (s5 !== peg$FAILED) {
            s4 = [s4, s5];
            s3 = s4;
          } else {
            peg$currPos = s3;
            s3 = peg$FAILED;
          }
          while (s3 !== peg$FAILED) {
            s2.push(s3);
            s3 = peg$currPos;
            s4 = input.charAt(peg$currPos);
            if (peg$r9.test(s4)) {
              peg$currPos++;
            } else {
              s4 = peg$FAILED;
              if (peg$silentFails === 0) {
                peg$fail(peg$e29);
              }
            }
            if (s4 === peg$FAILED) {
              s4 = null;
            }
            s5 = input.charAt(peg$currPos);
            if (peg$r10.test(s5)) {
              peg$currPos++;
            } else {
              s5 = peg$FAILED;
              if (peg$silentFails === 0) {
                peg$fail(peg$e30);
              }
            }
            if (s5 !== peg$FAILED) {
              s4 = [s4, s5];
              s3 = s4;
            } else {
              peg$currPos = s3;
              s3 = peg$FAILED;
            }
          }
          s1 = [s1, s2];
          s0 = s1;
        } else {
          peg$currPos = s0;
          s0 = peg$FAILED;
        }
        return s0;
      }
      function peg$parseHEX_DIGIT_SEQ() {
        let s0, s1, s2, s3, s4, s5;
        s0 = peg$currPos;
        s1 = input.charAt(peg$currPos);
        if (peg$r11.test(s1)) {
          peg$currPos++;
        } else {
          s1 = peg$FAILED;
          if (peg$silentFails === 0) {
            peg$fail(peg$e31);
          }
        }
        if (s1 !== peg$FAILED) {
          s2 = [];
          s3 = peg$currPos;
          s4 = input.charAt(peg$currPos);
          if (peg$r9.test(s4)) {
            peg$currPos++;
          } else {
            s4 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e29);
            }
          }
          if (s4 === peg$FAILED) {
            s4 = null;
          }
          s5 = input.charAt(peg$currPos);
          if (peg$r11.test(s5)) {
            peg$currPos++;
          } else {
            s5 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e31);
            }
          }
          if (s5 !== peg$FAILED) {
            s4 = [s4, s5];
            s3 = s4;
          } else {
            peg$currPos = s3;
            s3 = peg$FAILED;
          }
          while (s3 !== peg$FAILED) {
            s2.push(s3);
            s3 = peg$currPos;
            s4 = input.charAt(peg$currPos);
            if (peg$r9.test(s4)) {
              peg$currPos++;
            } else {
              s4 = peg$FAILED;
              if (peg$silentFails === 0) {
                peg$fail(peg$e29);
              }
            }
            if (s4 === peg$FAILED) {
              s4 = null;
            }
            s5 = input.charAt(peg$currPos);
            if (peg$r11.test(s5)) {
              peg$currPos++;
            } else {
              s5 = peg$FAILED;
              if (peg$silentFails === 0) {
                peg$fail(peg$e31);
              }
            }
            if (s5 !== peg$FAILED) {
              s4 = [s4, s5];
              s3 = s4;
            } else {
              peg$currPos = s3;
              s3 = peg$FAILED;
            }
          }
          s1 = [s1, s2];
          s0 = s1;
        } else {
          peg$currPos = s0;
          s0 = peg$FAILED;
        }
        return s0;
      }
      function peg$parseOCT_DIGIT_SEQ() {
        let s0, s1, s2, s3, s4, s5;
        s0 = peg$currPos;
        s1 = input.charAt(peg$currPos);
        if (peg$r12.test(s1)) {
          peg$currPos++;
        } else {
          s1 = peg$FAILED;
          if (peg$silentFails === 0) {
            peg$fail(peg$e32);
          }
        }
        if (s1 !== peg$FAILED) {
          s2 = [];
          s3 = peg$currPos;
          s4 = input.charAt(peg$currPos);
          if (peg$r9.test(s4)) {
            peg$currPos++;
          } else {
            s4 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e29);
            }
          }
          if (s4 === peg$FAILED) {
            s4 = null;
          }
          s5 = input.charAt(peg$currPos);
          if (peg$r12.test(s5)) {
            peg$currPos++;
          } else {
            s5 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e32);
            }
          }
          if (s5 !== peg$FAILED) {
            s4 = [s4, s5];
            s3 = s4;
          } else {
            peg$currPos = s3;
            s3 = peg$FAILED;
          }
          while (s3 !== peg$FAILED) {
            s2.push(s3);
            s3 = peg$currPos;
            s4 = input.charAt(peg$currPos);
            if (peg$r9.test(s4)) {
              peg$currPos++;
            } else {
              s4 = peg$FAILED;
              if (peg$silentFails === 0) {
                peg$fail(peg$e29);
              }
            }
            if (s4 === peg$FAILED) {
              s4 = null;
            }
            s5 = input.charAt(peg$currPos);
            if (peg$r12.test(s5)) {
              peg$currPos++;
            } else {
              s5 = peg$FAILED;
              if (peg$silentFails === 0) {
                peg$fail(peg$e32);
              }
            }
            if (s5 !== peg$FAILED) {
              s4 = [s4, s5];
              s3 = s4;
            } else {
              peg$currPos = s3;
              s3 = peg$FAILED;
            }
          }
          s1 = [s1, s2];
          s0 = s1;
        } else {
          peg$currPos = s0;
          s0 = peg$FAILED;
        }
        return s0;
      }
      function peg$parseBIN_DIGIT_SEQ() {
        let s0, s1, s2, s3, s4, s5;
        s0 = peg$currPos;
        s1 = input.charAt(peg$currPos);
        if (peg$r13.test(s1)) {
          peg$currPos++;
        } else {
          s1 = peg$FAILED;
          if (peg$silentFails === 0) {
            peg$fail(peg$e33);
          }
        }
        if (s1 !== peg$FAILED) {
          s2 = [];
          s3 = peg$currPos;
          s4 = input.charAt(peg$currPos);
          if (peg$r9.test(s4)) {
            peg$currPos++;
          } else {
            s4 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e29);
            }
          }
          if (s4 === peg$FAILED) {
            s4 = null;
          }
          s5 = input.charAt(peg$currPos);
          if (peg$r13.test(s5)) {
            peg$currPos++;
          } else {
            s5 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e33);
            }
          }
          if (s5 !== peg$FAILED) {
            s4 = [s4, s5];
            s3 = s4;
          } else {
            peg$currPos = s3;
            s3 = peg$FAILED;
          }
          while (s3 !== peg$FAILED) {
            s2.push(s3);
            s3 = peg$currPos;
            s4 = input.charAt(peg$currPos);
            if (peg$r9.test(s4)) {
              peg$currPos++;
            } else {
              s4 = peg$FAILED;
              if (peg$silentFails === 0) {
                peg$fail(peg$e29);
              }
            }
            if (s4 === peg$FAILED) {
              s4 = null;
            }
            s5 = input.charAt(peg$currPos);
            if (peg$r13.test(s5)) {
              peg$currPos++;
            } else {
              s5 = peg$FAILED;
              if (peg$silentFails === 0) {
                peg$fail(peg$e33);
              }
            }
            if (s5 !== peg$FAILED) {
              s4 = [s4, s5];
              s3 = s4;
            } else {
              peg$currPos = s3;
              s3 = peg$FAILED;
            }
          }
          s1 = [s1, s2];
          s0 = s1;
        } else {
          peg$currPos = s0;
          s0 = peg$FAILED;
        }
        return s0;
      }
      function peg$parseboolean() {
        let s0, s1;
        s0 = peg$currPos;
        if (input.substr(peg$currPos, 4) === peg$c19) {
          s1 = peg$c19;
          peg$currPos += 4;
        } else {
          s1 = peg$FAILED;
          if (peg$silentFails === 0) {
            peg$fail(peg$e34);
          }
        }
        if (s1 !== peg$FAILED) {
          peg$savedPos = s0;
          s1 = peg$f48();
        }
        s0 = s1;
        if (s0 === peg$FAILED) {
          s0 = peg$currPos;
          if (input.substr(peg$currPos, 5) === peg$c20) {
            s1 = peg$c20;
            peg$currPos += 5;
          } else {
            s1 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e35);
            }
          }
          if (s1 !== peg$FAILED) {
            peg$savedPos = s0;
            s1 = peg$f49();
          }
          s0 = s1;
        }
        return s0;
      }
      function peg$parsearray() {
        let s0, s1, s2, s3, s4, s5, s6, s7, s8, s9;
        s0 = peg$currPos;
        if (input.charCodeAt(peg$currPos) === 91) {
          s1 = peg$c1;
          peg$currPos++;
        } else {
          s1 = peg$FAILED;
          if (peg$silentFails === 0) {
            peg$fail(peg$e2);
          }
        }
        if (s1 !== peg$FAILED) {
          s2 = [];
          s3 = peg$parsearray_sep();
          while (s3 !== peg$FAILED) {
            s2.push(s3);
            s3 = peg$parsearray_sep();
          }
          if (input.charCodeAt(peg$currPos) === 93) {
            s3 = peg$c2;
            peg$currPos++;
          } else {
            s3 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e3);
            }
          }
          if (s3 !== peg$FAILED) {
            peg$savedPos = s0;
            s0 = peg$f50();
          } else {
            peg$currPos = s0;
            s0 = peg$FAILED;
          }
        } else {
          peg$currPos = s0;
          s0 = peg$FAILED;
        }
        if (s0 === peg$FAILED) {
          s0 = peg$currPos;
          if (input.charCodeAt(peg$currPos) === 91) {
            s1 = peg$c1;
            peg$currPos++;
          } else {
            s1 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e2);
            }
          }
          if (s1 !== peg$FAILED) {
            s2 = [];
            s3 = peg$parsearray_sep();
            while (s3 !== peg$FAILED) {
              s2.push(s3);
              s3 = peg$parsearray_sep();
            }
            s3 = peg$parsevalue();
            if (s3 !== peg$FAILED) {
              s4 = [];
              s5 = peg$currPos;
              s6 = [];
              s7 = peg$parsearray_sep();
              while (s7 !== peg$FAILED) {
                s6.push(s7);
                s7 = peg$parsearray_sep();
              }
              if (input.charCodeAt(peg$currPos) === 44) {
                s7 = peg$c21;
                peg$currPos++;
              } else {
                s7 = peg$FAILED;
                if (peg$silentFails === 0) {
                  peg$fail(peg$e36);
                }
              }
              if (s7 !== peg$FAILED) {
                s8 = [];
                s9 = peg$parsearray_sep();
                while (s9 !== peg$FAILED) {
                  s8.push(s9);
                  s9 = peg$parsearray_sep();
                }
                s9 = peg$parsevalue();
                if (s9 !== peg$FAILED) {
                  peg$savedPos = s5;
                  s5 = peg$f51(s3, s9);
                } else {
                  peg$currPos = s5;
                  s5 = peg$FAILED;
                }
              } else {
                peg$currPos = s5;
                s5 = peg$FAILED;
              }
              while (s5 !== peg$FAILED) {
                s4.push(s5);
                s5 = peg$currPos;
                s6 = [];
                s7 = peg$parsearray_sep();
                while (s7 !== peg$FAILED) {
                  s6.push(s7);
                  s7 = peg$parsearray_sep();
                }
                if (input.charCodeAt(peg$currPos) === 44) {
                  s7 = peg$c21;
                  peg$currPos++;
                } else {
                  s7 = peg$FAILED;
                  if (peg$silentFails === 0) {
                    peg$fail(peg$e36);
                  }
                }
                if (s7 !== peg$FAILED) {
                  s8 = [];
                  s9 = peg$parsearray_sep();
                  while (s9 !== peg$FAILED) {
                    s8.push(s9);
                    s9 = peg$parsearray_sep();
                  }
                  s9 = peg$parsevalue();
                  if (s9 !== peg$FAILED) {
                    peg$savedPos = s5;
                    s5 = peg$f51(s3, s9);
                  } else {
                    peg$currPos = s5;
                    s5 = peg$FAILED;
                  }
                } else {
                  peg$currPos = s5;
                  s5 = peg$FAILED;
                }
              }
              s5 = [];
              s6 = peg$parsearray_sep();
              while (s6 !== peg$FAILED) {
                s5.push(s6);
                s6 = peg$parsearray_sep();
              }
              if (input.charCodeAt(peg$currPos) === 44) {
                s6 = peg$c21;
                peg$currPos++;
              } else {
                s6 = peg$FAILED;
                if (peg$silentFails === 0) {
                  peg$fail(peg$e36);
                }
              }
              if (s6 === peg$FAILED) {
                s6 = null;
              }
              s7 = [];
              s8 = peg$parsearray_sep();
              while (s8 !== peg$FAILED) {
                s7.push(s8);
                s8 = peg$parsearray_sep();
              }
              if (input.charCodeAt(peg$currPos) === 93) {
                s8 = peg$c2;
                peg$currPos++;
              } else {
                s8 = peg$FAILED;
                if (peg$silentFails === 0) {
                  peg$fail(peg$e3);
                }
              }
              if (s8 !== peg$FAILED) {
                peg$savedPos = s0;
                s0 = peg$f52(s3, s4);
              } else {
                peg$currPos = s0;
                s0 = peg$FAILED;
              }
            } else {
              peg$currPos = s0;
              s0 = peg$FAILED;
            }
          } else {
            peg$currPos = s0;
            s0 = peg$FAILED;
          }
        }
        return s0;
      }
      function peg$parsearray_sep() {
        let s0;
        s0 = peg$parseS();
        if (s0 === peg$FAILED) {
          s0 = peg$parseNL();
          if (s0 === peg$FAILED) {
            s0 = peg$parsecomment();
          }
        }
        return s0;
      }
      function peg$parseinline_table() {
        let s0, s1, s2, s3, s4, s5, s6, s7, s8, s9;
        s0 = peg$currPos;
        if (input.charCodeAt(peg$currPos) === 123) {
          s1 = peg$c22;
          peg$currPos++;
        } else {
          s1 = peg$FAILED;
          if (peg$silentFails === 0) {
            peg$fail(peg$e37);
          }
        }
        if (s1 !== peg$FAILED) {
          s2 = [];
          s3 = peg$parseinline_sep();
          while (s3 !== peg$FAILED) {
            s2.push(s3);
            s3 = peg$parseinline_sep();
          }
          if (input.charCodeAt(peg$currPos) === 125) {
            s3 = peg$c23;
            peg$currPos++;
          } else {
            s3 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e38);
            }
          }
          if (s3 !== peg$FAILED) {
            peg$savedPos = s0;
            s0 = peg$f53();
          } else {
            peg$currPos = s0;
            s0 = peg$FAILED;
          }
        } else {
          peg$currPos = s0;
          s0 = peg$FAILED;
        }
        if (s0 === peg$FAILED) {
          s0 = peg$currPos;
          if (input.charCodeAt(peg$currPos) === 123) {
            s1 = peg$c22;
            peg$currPos++;
          } else {
            s1 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e37);
            }
          }
          if (s1 !== peg$FAILED) {
            s2 = [];
            s3 = peg$parseinline_sep();
            while (s3 !== peg$FAILED) {
              s2.push(s3);
              s3 = peg$parseinline_sep();
            }
            s3 = peg$parseinline_table_entry();
            if (s3 !== peg$FAILED) {
              s4 = [];
              s5 = peg$currPos;
              s6 = [];
              s7 = peg$parseinline_sep();
              while (s7 !== peg$FAILED) {
                s6.push(s7);
                s7 = peg$parseinline_sep();
              }
              if (input.charCodeAt(peg$currPos) === 44) {
                s7 = peg$c21;
                peg$currPos++;
              } else {
                s7 = peg$FAILED;
                if (peg$silentFails === 0) {
                  peg$fail(peg$e36);
                }
              }
              if (s7 !== peg$FAILED) {
                s8 = [];
                s9 = peg$parseinline_sep();
                while (s9 !== peg$FAILED) {
                  s8.push(s9);
                  s9 = peg$parseinline_sep();
                }
                s9 = peg$parseinline_table_entry();
                if (s9 !== peg$FAILED) {
                  peg$savedPos = s5;
                  s5 = peg$f54(s3, s9);
                } else {
                  peg$currPos = s5;
                  s5 = peg$FAILED;
                }
              } else {
                peg$currPos = s5;
                s5 = peg$FAILED;
              }
              while (s5 !== peg$FAILED) {
                s4.push(s5);
                s5 = peg$currPos;
                s6 = [];
                s7 = peg$parseinline_sep();
                while (s7 !== peg$FAILED) {
                  s6.push(s7);
                  s7 = peg$parseinline_sep();
                }
                if (input.charCodeAt(peg$currPos) === 44) {
                  s7 = peg$c21;
                  peg$currPos++;
                } else {
                  s7 = peg$FAILED;
                  if (peg$silentFails === 0) {
                    peg$fail(peg$e36);
                  }
                }
                if (s7 !== peg$FAILED) {
                  s8 = [];
                  s9 = peg$parseinline_sep();
                  while (s9 !== peg$FAILED) {
                    s8.push(s9);
                    s9 = peg$parseinline_sep();
                  }
                  s9 = peg$parseinline_table_entry();
                  if (s9 !== peg$FAILED) {
                    peg$savedPos = s5;
                    s5 = peg$f54(s3, s9);
                  } else {
                    peg$currPos = s5;
                    s5 = peg$FAILED;
                  }
                } else {
                  peg$currPos = s5;
                  s5 = peg$FAILED;
                }
              }
              s5 = [];
              s6 = peg$parseinline_sep();
              while (s6 !== peg$FAILED) {
                s5.push(s6);
                s6 = peg$parseinline_sep();
              }
              if (input.charCodeAt(peg$currPos) === 44) {
                s6 = peg$c21;
                peg$currPos++;
              } else {
                s6 = peg$FAILED;
                if (peg$silentFails === 0) {
                  peg$fail(peg$e36);
                }
              }
              if (s6 === peg$FAILED) {
                s6 = null;
              }
              s7 = [];
              s8 = peg$parseinline_sep();
              while (s8 !== peg$FAILED) {
                s7.push(s8);
                s8 = peg$parseinline_sep();
              }
              if (input.charCodeAt(peg$currPos) === 125) {
                s8 = peg$c23;
                peg$currPos++;
              } else {
                s8 = peg$FAILED;
                if (peg$silentFails === 0) {
                  peg$fail(peg$e38);
                }
              }
              if (s8 !== peg$FAILED) {
                peg$savedPos = s0;
                s0 = peg$f55(s3, s4);
              } else {
                peg$currPos = s0;
                s0 = peg$FAILED;
              }
            } else {
              peg$currPos = s0;
              s0 = peg$FAILED;
            }
          } else {
            peg$currPos = s0;
            s0 = peg$FAILED;
          }
        }
        return s0;
      }
      function peg$parseinline_table_entry() {
        let s0, s1, s2, s3, s4, s5;
        s0 = peg$currPos;
        s1 = peg$parseinline_key();
        if (s1 !== peg$FAILED) {
          s2 = [];
          s3 = peg$parseS();
          while (s3 !== peg$FAILED) {
            s2.push(s3);
            s3 = peg$parseS();
          }
          if (input.charCodeAt(peg$currPos) === 61) {
            s3 = peg$c4;
            peg$currPos++;
          } else {
            s3 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e5);
            }
          }
          if (s3 !== peg$FAILED) {
            s4 = [];
            s5 = peg$parseS();
            while (s5 !== peg$FAILED) {
              s4.push(s5);
              s5 = peg$parseS();
            }
            s5 = peg$parsevalue();
            if (s5 !== peg$FAILED) {
              peg$savedPos = s0;
              s0 = peg$f56(s1, s5);
            } else {
              peg$currPos = s0;
              s0 = peg$FAILED;
            }
          } else {
            peg$currPos = s0;
            s0 = peg$FAILED;
          }
        } else {
          peg$currPos = s0;
          s0 = peg$FAILED;
        }
        return s0;
      }
      function peg$parseinline_sep() {
        let s0;
        s0 = peg$parseS();
        if (s0 === peg$FAILED) {
          s0 = peg$parseNL();
          if (s0 === peg$FAILED) {
            s0 = peg$parsecomment();
          }
        }
        return s0;
      }
      function peg$parseinline_key() {
        let s0, s1, s2, s3;
        s0 = peg$currPos;
        s1 = [];
        s2 = peg$parseinline_dot_key_part();
        if (s2 !== peg$FAILED) {
          while (s2 !== peg$FAILED) {
            s1.push(s2);
            s2 = peg$parseinline_dot_key_part();
          }
        } else {
          s1 = peg$FAILED;
        }
        if (s1 !== peg$FAILED) {
          s2 = [];
          s3 = peg$parseS();
          while (s3 !== peg$FAILED) {
            s2.push(s3);
            s3 = peg$parseS();
          }
          s3 = peg$parsesimple_key();
          if (s3 !== peg$FAILED) {
            peg$savedPos = s0;
            s0 = peg$f57(s1, s3);
          } else {
            peg$currPos = s0;
            s0 = peg$FAILED;
          }
        } else {
          peg$currPos = s0;
          s0 = peg$FAILED;
        }
        if (s0 === peg$FAILED) {
          s0 = peg$currPos;
          s1 = peg$parsesimple_key();
          if (s1 !== peg$FAILED) {
            peg$savedPos = s0;
            s1 = peg$f58(s1);
          }
          s0 = s1;
        }
        return s0;
      }
      function peg$parseinline_dot_key_part() {
        let s0, s1, s2, s3, s4;
        s0 = peg$currPos;
        s1 = [];
        s2 = peg$parseS();
        while (s2 !== peg$FAILED) {
          s1.push(s2);
          s2 = peg$parseS();
        }
        s2 = peg$parsesimple_key();
        if (s2 !== peg$FAILED) {
          s3 = [];
          s4 = peg$parseS();
          while (s4 !== peg$FAILED) {
            s3.push(s4);
            s4 = peg$parseS();
          }
          if (input.charCodeAt(peg$currPos) === 46) {
            s4 = peg$c3;
            peg$currPos++;
          } else {
            s4 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e4);
            }
          }
          if (s4 !== peg$FAILED) {
            peg$savedPos = s0;
            s0 = peg$f59(s2);
          } else {
            peg$currPos = s0;
            s0 = peg$FAILED;
          }
        } else {
          peg$currPos = s0;
          s0 = peg$FAILED;
        }
        return s0;
      }
      function peg$parsesimple_key() {
        let s0;
        s0 = peg$parsekey();
        if (s0 === peg$FAILED) {
          s0 = peg$parsequoted_key();
        }
        return s0;
      }
      function peg$parsesecfragment() {
        let s0, s1, s2, s3, s4;
        s0 = peg$currPos;
        s1 = peg$currPos;
        if (input.charCodeAt(peg$currPos) === 46) {
          s2 = peg$c3;
          peg$currPos++;
        } else {
          s2 = peg$FAILED;
          if (peg$silentFails === 0) {
            peg$fail(peg$e4);
          }
        }
        if (s2 !== peg$FAILED) {
          s3 = [];
          s4 = peg$parseDIGIT();
          if (s4 !== peg$FAILED) {
            while (s4 !== peg$FAILED) {
              s3.push(s4);
              s4 = peg$parseDIGIT();
            }
          } else {
            s3 = peg$FAILED;
          }
          if (s3 !== peg$FAILED) {
            s2 = [s2, s3];
            s1 = s2;
          } else {
            peg$currPos = s1;
            s1 = peg$FAILED;
          }
        } else {
          peg$currPos = s1;
          s1 = peg$FAILED;
        }
        if (s1 !== peg$FAILED) {
          s0 = input.substring(s0, peg$currPos);
        } else {
          s0 = s1;
        }
        return s0;
      }
      function peg$parsedate_part() {
        let s0, s1, s2, s3, s4, s5, s6, s7, s8, s9, s10, s11;
        s0 = peg$currPos;
        s1 = peg$currPos;
        s2 = peg$parseDIGIT();
        if (s2 !== peg$FAILED) {
          s3 = peg$parseDIGIT();
          if (s3 !== peg$FAILED) {
            s4 = peg$parseDIGIT();
            if (s4 !== peg$FAILED) {
              s5 = peg$parseDIGIT();
              if (s5 !== peg$FAILED) {
                if (input.charCodeAt(peg$currPos) === 45) {
                  s6 = peg$c24;
                  peg$currPos++;
                } else {
                  s6 = peg$FAILED;
                  if (peg$silentFails === 0) {
                    peg$fail(peg$e39);
                  }
                }
                if (s6 !== peg$FAILED) {
                  s7 = peg$parseDIGIT();
                  if (s7 !== peg$FAILED) {
                    s8 = peg$parseDIGIT();
                    if (s8 !== peg$FAILED) {
                      if (input.charCodeAt(peg$currPos) === 45) {
                        s9 = peg$c24;
                        peg$currPos++;
                      } else {
                        s9 = peg$FAILED;
                        if (peg$silentFails === 0) {
                          peg$fail(peg$e39);
                        }
                      }
                      if (s9 !== peg$FAILED) {
                        s10 = peg$parseDIGIT();
                        if (s10 !== peg$FAILED) {
                          s11 = peg$parseDIGIT();
                          if (s11 !== peg$FAILED) {
                            s2 = [s2, s3, s4, s5, s6, s7, s8, s9, s10, s11];
                            s1 = s2;
                          } else {
                            peg$currPos = s1;
                            s1 = peg$FAILED;
                          }
                        } else {
                          peg$currPos = s1;
                          s1 = peg$FAILED;
                        }
                      } else {
                        peg$currPos = s1;
                        s1 = peg$FAILED;
                      }
                    } else {
                      peg$currPos = s1;
                      s1 = peg$FAILED;
                    }
                  } else {
                    peg$currPos = s1;
                    s1 = peg$FAILED;
                  }
                } else {
                  peg$currPos = s1;
                  s1 = peg$FAILED;
                }
              } else {
                peg$currPos = s1;
                s1 = peg$FAILED;
              }
            } else {
              peg$currPos = s1;
              s1 = peg$FAILED;
            }
          } else {
            peg$currPos = s1;
            s1 = peg$FAILED;
          }
        } else {
          peg$currPos = s1;
          s1 = peg$FAILED;
        }
        if (s1 !== peg$FAILED) {
          s0 = input.substring(s0, peg$currPos);
        } else {
          s0 = s1;
        }
        return s0;
      }
      function peg$parsetime_part() {
        let s0, s1, s2, s3, s4, s5, s6, s7, s8, s9, s10;
        s0 = peg$currPos;
        s1 = peg$currPos;
        s2 = peg$currPos;
        s3 = peg$parseDIGIT();
        if (s3 !== peg$FAILED) {
          s4 = peg$parseDIGIT();
          if (s4 !== peg$FAILED) {
            if (input.charCodeAt(peg$currPos) === 58) {
              s5 = peg$c25;
              peg$currPos++;
            } else {
              s5 = peg$FAILED;
              if (peg$silentFails === 0) {
                peg$fail(peg$e40);
              }
            }
            if (s5 !== peg$FAILED) {
              s6 = peg$parseDIGIT();
              if (s6 !== peg$FAILED) {
                s7 = peg$parseDIGIT();
                if (s7 !== peg$FAILED) {
                  if (input.charCodeAt(peg$currPos) === 58) {
                    s8 = peg$c25;
                    peg$currPos++;
                  } else {
                    s8 = peg$FAILED;
                    if (peg$silentFails === 0) {
                      peg$fail(peg$e40);
                    }
                  }
                  if (s8 !== peg$FAILED) {
                    s9 = peg$parseDIGIT();
                    if (s9 !== peg$FAILED) {
                      s10 = peg$parseDIGIT();
                      if (s10 !== peg$FAILED) {
                        s3 = [s3, s4, s5, s6, s7, s8, s9, s10];
                        s2 = s3;
                      } else {
                        peg$currPos = s2;
                        s2 = peg$FAILED;
                      }
                    } else {
                      peg$currPos = s2;
                      s2 = peg$FAILED;
                    }
                  } else {
                    peg$currPos = s2;
                    s2 = peg$FAILED;
                  }
                } else {
                  peg$currPos = s2;
                  s2 = peg$FAILED;
                }
              } else {
                peg$currPos = s2;
                s2 = peg$FAILED;
              }
            } else {
              peg$currPos = s2;
              s2 = peg$FAILED;
            }
          } else {
            peg$currPos = s2;
            s2 = peg$FAILED;
          }
        } else {
          peg$currPos = s2;
          s2 = peg$FAILED;
        }
        if (s2 !== peg$FAILED) {
          s1 = input.substring(s1, peg$currPos);
        } else {
          s1 = s2;
        }
        if (s1 !== peg$FAILED) {
          s2 = peg$parsesecfragment();
          if (s2 === peg$FAILED) {
            s2 = null;
          }
          peg$savedPos = s0;
          s0 = peg$f60(s1, s2);
        } else {
          peg$currPos = s0;
          s0 = peg$FAILED;
        }
        if (s0 === peg$FAILED) {
          s0 = peg$currPos;
          s1 = peg$currPos;
          s2 = peg$currPos;
          s3 = peg$parseDIGIT();
          if (s3 !== peg$FAILED) {
            s4 = peg$parseDIGIT();
            if (s4 !== peg$FAILED) {
              if (input.charCodeAt(peg$currPos) === 58) {
                s5 = peg$c25;
                peg$currPos++;
              } else {
                s5 = peg$FAILED;
                if (peg$silentFails === 0) {
                  peg$fail(peg$e40);
                }
              }
              if (s5 !== peg$FAILED) {
                s6 = peg$parseDIGIT();
                if (s6 !== peg$FAILED) {
                  s7 = peg$parseDIGIT();
                  if (s7 !== peg$FAILED) {
                    s3 = [s3, s4, s5, s6, s7];
                    s2 = s3;
                  } else {
                    peg$currPos = s2;
                    s2 = peg$FAILED;
                  }
                } else {
                  peg$currPos = s2;
                  s2 = peg$FAILED;
                }
              } else {
                peg$currPos = s2;
                s2 = peg$FAILED;
              }
            } else {
              peg$currPos = s2;
              s2 = peg$FAILED;
            }
          } else {
            peg$currPos = s2;
            s2 = peg$FAILED;
          }
          if (s2 !== peg$FAILED) {
            s1 = input.substring(s1, peg$currPos);
          } else {
            s1 = s2;
          }
          if (s1 !== peg$FAILED) {
            s2 = peg$currPos;
            peg$silentFails++;
            if (input.charCodeAt(peg$currPos) === 58) {
              s3 = peg$c25;
              peg$currPos++;
            } else {
              s3 = peg$FAILED;
              if (peg$silentFails === 0) {
                peg$fail(peg$e40);
              }
            }
            peg$silentFails--;
            if (s3 === peg$FAILED) {
              s2 = void 0;
            } else {
              peg$currPos = s2;
              s2 = peg$FAILED;
            }
            if (s2 !== peg$FAILED) {
              peg$savedPos = s0;
              s0 = peg$f61(s1);
            } else {
              peg$currPos = s0;
              s0 = peg$FAILED;
            }
          } else {
            peg$currPos = s0;
            s0 = peg$FAILED;
          }
        }
        return s0;
      }
      function peg$parseoffset() {
        let s0, s1, s2, s3, s4, s5, s6, s7;
        s0 = peg$currPos;
        s1 = input.charAt(peg$currPos);
        if (s1.toLowerCase() === peg$c26) {
          peg$currPos++;
        } else {
          s1 = peg$FAILED;
          if (peg$silentFails === 0) {
            peg$fail(peg$e41);
          }
        }
        if (s1 !== peg$FAILED) {
          peg$savedPos = s0;
          s1 = peg$f62();
        }
        s0 = s1;
        if (s0 === peg$FAILED) {
          s0 = peg$currPos;
          s1 = peg$currPos;
          s2 = input.charAt(peg$currPos);
          if (peg$r1.test(s2)) {
            peg$currPos++;
          } else {
            s2 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e6);
            }
          }
          if (s2 !== peg$FAILED) {
            s3 = peg$parseDIGIT();
            if (s3 !== peg$FAILED) {
              s4 = peg$parseDIGIT();
              if (s4 !== peg$FAILED) {
                if (input.charCodeAt(peg$currPos) === 58) {
                  s5 = peg$c25;
                  peg$currPos++;
                } else {
                  s5 = peg$FAILED;
                  if (peg$silentFails === 0) {
                    peg$fail(peg$e40);
                  }
                }
                if (s5 !== peg$FAILED) {
                  s6 = peg$parseDIGIT();
                  if (s6 !== peg$FAILED) {
                    s7 = peg$parseDIGIT();
                    if (s7 !== peg$FAILED) {
                      s2 = [s2, s3, s4, s5, s6, s7];
                      s1 = s2;
                    } else {
                      peg$currPos = s1;
                      s1 = peg$FAILED;
                    }
                  } else {
                    peg$currPos = s1;
                    s1 = peg$FAILED;
                  }
                } else {
                  peg$currPos = s1;
                  s1 = peg$FAILED;
                }
              } else {
                peg$currPos = s1;
                s1 = peg$FAILED;
              }
            } else {
              peg$currPos = s1;
              s1 = peg$FAILED;
            }
          } else {
            peg$currPos = s1;
            s1 = peg$FAILED;
          }
          if (s1 !== peg$FAILED) {
            s0 = input.substring(s0, peg$currPos);
          } else {
            s0 = s1;
          }
        }
        return s0;
      }
      function peg$parsedatetime() {
        let s0, s1, s2, s3, s4;
        s0 = peg$currPos;
        s1 = peg$parsedate_part();
        if (s1 !== peg$FAILED) {
          s2 = peg$parsedatetime_delim();
          if (s2 !== peg$FAILED) {
            s3 = peg$parsetime_part();
            if (s3 !== peg$FAILED) {
              s4 = peg$parseoffset();
              if (s4 !== peg$FAILED) {
                peg$savedPos = s0;
                s0 = peg$f63(s1, s3, s4);
              } else {
                peg$currPos = s0;
                s0 = peg$FAILED;
              }
            } else {
              peg$currPos = s0;
              s0 = peg$FAILED;
            }
          } else {
            peg$currPos = s0;
            s0 = peg$FAILED;
          }
        } else {
          peg$currPos = s0;
          s0 = peg$FAILED;
        }
        if (s0 === peg$FAILED) {
          s0 = peg$currPos;
          s1 = peg$parsedate_part();
          if (s1 !== peg$FAILED) {
            s2 = peg$parsedatetime_delim();
            if (s2 !== peg$FAILED) {
              s3 = peg$parsetime_part();
              if (s3 !== peg$FAILED) {
                peg$savedPos = s0;
                s0 = peg$f64(s1, s3);
              } else {
                peg$currPos = s0;
                s0 = peg$FAILED;
              }
            } else {
              peg$currPos = s0;
              s0 = peg$FAILED;
            }
          } else {
            peg$currPos = s0;
            s0 = peg$FAILED;
          }
          if (s0 === peg$FAILED) {
            s0 = peg$currPos;
            s1 = peg$parsedate_part();
            if (s1 !== peg$FAILED) {
              s2 = peg$currPos;
              peg$silentFails++;
              s3 = peg$parsedatetime_delim();
              peg$silentFails--;
              if (s3 === peg$FAILED) {
                s2 = void 0;
              } else {
                peg$currPos = s2;
                s2 = peg$FAILED;
              }
              if (s2 !== peg$FAILED) {
                peg$savedPos = s0;
                s0 = peg$f65(s1);
              } else {
                peg$currPos = s0;
                s0 = peg$FAILED;
              }
            } else {
              peg$currPos = s0;
              s0 = peg$FAILED;
            }
            if (s0 === peg$FAILED) {
              s0 = peg$currPos;
              s1 = peg$parsetime_part();
              if (s1 !== peg$FAILED) {
                peg$savedPos = s0;
                s1 = peg$f66(s1);
              }
              s0 = s1;
            }
          }
        }
        return s0;
      }
      function peg$parsedatetime_delim() {
        let s0, s1, s2, s3;
        s0 = input.charAt(peg$currPos);
        if (s0.toLowerCase() === peg$c27) {
          peg$currPos++;
        } else {
          s0 = peg$FAILED;
          if (peg$silentFails === 0) {
            peg$fail(peg$e42);
          }
        }
        if (s0 === peg$FAILED) {
          s0 = peg$currPos;
          if (input.charCodeAt(peg$currPos) === 32) {
            s1 = peg$c28;
            peg$currPos++;
          } else {
            s1 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e43);
            }
          }
          if (s1 !== peg$FAILED) {
            s2 = peg$currPos;
            peg$silentFails++;
            s3 = peg$parseDIGIT();
            peg$silentFails--;
            if (s3 !== peg$FAILED) {
              peg$currPos = s2;
              s2 = void 0;
            } else {
              s2 = peg$FAILED;
            }
            if (s2 !== peg$FAILED) {
              s1 = [s1, s2];
              s0 = s1;
            } else {
              peg$currPos = s0;
              s0 = peg$FAILED;
            }
          } else {
            peg$currPos = s0;
            s0 = peg$FAILED;
          }
        }
        return s0;
      }
      function peg$parseS() {
        let s0;
        s0 = input.charAt(peg$currPos);
        if (peg$r14.test(s0)) {
          peg$currPos++;
        } else {
          s0 = peg$FAILED;
          if (peg$silentFails === 0) {
            peg$fail(peg$e44);
          }
        }
        return s0;
      }
      function peg$parseNL() {
        let s0, s1, s2;
        if (input.charCodeAt(peg$currPos) === 10) {
          s0 = peg$c29;
          peg$currPos++;
        } else {
          s0 = peg$FAILED;
          if (peg$silentFails === 0) {
            peg$fail(peg$e45);
          }
        }
        if (s0 === peg$FAILED) {
          s0 = peg$currPos;
          if (input.charCodeAt(peg$currPos) === 13) {
            s1 = peg$c30;
            peg$currPos++;
          } else {
            s1 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e46);
            }
          }
          if (s1 !== peg$FAILED) {
            if (input.charCodeAt(peg$currPos) === 10) {
              s2 = peg$c29;
              peg$currPos++;
            } else {
              s2 = peg$FAILED;
              if (peg$silentFails === 0) {
                peg$fail(peg$e45);
              }
            }
            if (s2 !== peg$FAILED) {
              s1 = [s1, s2];
              s0 = s1;
            } else {
              peg$currPos = s0;
              s0 = peg$FAILED;
            }
          } else {
            peg$currPos = s0;
            s0 = peg$FAILED;
          }
        }
        return s0;
      }
      function peg$parseNLS() {
        let s0;
        s0 = peg$parseNL();
        if (s0 === peg$FAILED) {
          s0 = peg$parseS();
        }
        return s0;
      }
      function peg$parseEOF() {
        let s0, s1;
        s0 = peg$currPos;
        peg$silentFails++;
        if (input.length > peg$currPos) {
          s1 = input.charAt(peg$currPos);
          peg$currPos++;
        } else {
          s1 = peg$FAILED;
          if (peg$silentFails === 0) {
            peg$fail(peg$e14);
          }
        }
        peg$silentFails--;
        if (s1 === peg$FAILED) {
          s0 = void 0;
        } else {
          peg$currPos = s0;
          s0 = peg$FAILED;
        }
        return s0;
      }
      function peg$parseBOM() {
        let s0;
        if (input.charCodeAt(peg$currPos) === 65279) {
          s0 = peg$c31;
          peg$currPos++;
        } else {
          s0 = peg$FAILED;
          if (peg$silentFails === 0) {
            peg$fail(peg$e47);
          }
        }
        return s0;
      }
      function peg$parseDIGIT() {
        let s0;
        s0 = input.charAt(peg$currPos);
        if (peg$r10.test(s0)) {
          peg$currPos++;
        } else {
          s0 = peg$FAILED;
          if (peg$silentFails === 0) {
            peg$fail(peg$e30);
          }
        }
        return s0;
      }
      function peg$parseHEX() {
        let s0;
        s0 = input.charAt(peg$currPos);
        if (peg$r11.test(s0)) {
          peg$currPos++;
        } else {
          s0 = peg$FAILED;
          if (peg$silentFails === 0) {
            peg$fail(peg$e31);
          }
        }
        return s0;
      }
      function peg$parseASCII_BASIC() {
        let s0;
        s0 = input.charAt(peg$currPos);
        if (peg$r15.test(s0)) {
          peg$currPos++;
        } else {
          s0 = peg$FAILED;
          if (peg$silentFails === 0) {
            peg$fail(peg$e48);
          }
        }
        return s0;
      }
      function peg$parseESCAPED() {
        let s0, s1, s2;
        s0 = peg$currPos;
        if (input.charCodeAt(peg$currPos) === 92) {
          s1 = peg$c11;
          peg$currPos++;
        } else {
          s1 = peg$FAILED;
          if (peg$silentFails === 0) {
            peg$fail(peg$e13);
          }
        }
        if (s1 !== peg$FAILED) {
          s2 = input.charAt(peg$currPos);
          if (peg$r16.test(s2)) {
            peg$currPos++;
          } else {
            s2 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e49);
            }
          }
          if (s2 !== peg$FAILED) {
            peg$savedPos = s0;
            s0 = peg$f67(s2);
          } else {
            peg$currPos = s0;
            s0 = peg$FAILED;
          }
        } else {
          peg$currPos = s0;
          s0 = peg$FAILED;
        }
        if (s0 === peg$FAILED) {
          s0 = peg$parseESCAPED_UNICODE();
        }
        return s0;
      }
      function peg$parseESCAPED_UNICODE() {
        let s0, s1, s2, s3, s4, s5, s6, s7, s8, s9, s10, s11;
        s0 = peg$currPos;
        if (input.substr(peg$currPos, 2) === peg$c32) {
          s1 = peg$c32;
          peg$currPos += 2;
        } else {
          s1 = peg$FAILED;
          if (peg$silentFails === 0) {
            peg$fail(peg$e50);
          }
        }
        if (s1 !== peg$FAILED) {
          s2 = peg$currPos;
          s3 = peg$currPos;
          s4 = peg$parseHEX();
          if (s4 !== peg$FAILED) {
            s5 = peg$parseHEX();
            if (s5 !== peg$FAILED) {
              s6 = peg$parseHEX();
              if (s6 !== peg$FAILED) {
                s7 = peg$parseHEX();
                if (s7 !== peg$FAILED) {
                  s8 = peg$parseHEX();
                  if (s8 !== peg$FAILED) {
                    s9 = peg$parseHEX();
                    if (s9 !== peg$FAILED) {
                      s10 = peg$parseHEX();
                      if (s10 !== peg$FAILED) {
                        s11 = peg$parseHEX();
                        if (s11 !== peg$FAILED) {
                          s4 = [s4, s5, s6, s7, s8, s9, s10, s11];
                          s3 = s4;
                        } else {
                          peg$currPos = s3;
                          s3 = peg$FAILED;
                        }
                      } else {
                        peg$currPos = s3;
                        s3 = peg$FAILED;
                      }
                    } else {
                      peg$currPos = s3;
                      s3 = peg$FAILED;
                    }
                  } else {
                    peg$currPos = s3;
                    s3 = peg$FAILED;
                  }
                } else {
                  peg$currPos = s3;
                  s3 = peg$FAILED;
                }
              } else {
                peg$currPos = s3;
                s3 = peg$FAILED;
              }
            } else {
              peg$currPos = s3;
              s3 = peg$FAILED;
            }
          } else {
            peg$currPos = s3;
            s3 = peg$FAILED;
          }
          if (s3 !== peg$FAILED) {
            s2 = input.substring(s2, peg$currPos);
          } else {
            s2 = s3;
          }
          if (s2 !== peg$FAILED) {
            peg$savedPos = s0;
            s0 = peg$f68(s2);
          } else {
            peg$currPos = s0;
            s0 = peg$FAILED;
          }
        } else {
          peg$currPos = s0;
          s0 = peg$FAILED;
        }
        if (s0 === peg$FAILED) {
          s0 = peg$currPos;
          if (input.substr(peg$currPos, 2) === peg$c33) {
            s1 = peg$c33;
            peg$currPos += 2;
          } else {
            s1 = peg$FAILED;
            if (peg$silentFails === 0) {
              peg$fail(peg$e51);
            }
          }
          if (s1 !== peg$FAILED) {
            s2 = peg$currPos;
            s3 = peg$currPos;
            s4 = peg$parseHEX();
            if (s4 !== peg$FAILED) {
              s5 = peg$parseHEX();
              if (s5 !== peg$FAILED) {
                s6 = peg$parseHEX();
                if (s6 !== peg$FAILED) {
                  s7 = peg$parseHEX();
                  if (s7 !== peg$FAILED) {
                    s4 = [s4, s5, s6, s7];
                    s3 = s4;
                  } else {
                    peg$currPos = s3;
                    s3 = peg$FAILED;
                  }
                } else {
                  peg$currPos = s3;
                  s3 = peg$FAILED;
                }
              } else {
                peg$currPos = s3;
                s3 = peg$FAILED;
              }
            } else {
              peg$currPos = s3;
              s3 = peg$FAILED;
            }
            if (s3 !== peg$FAILED) {
              s2 = input.substring(s2, peg$currPos);
            } else {
              s2 = s3;
            }
            if (s2 !== peg$FAILED) {
              peg$savedPos = s0;
              s0 = peg$f69(s2);
            } else {
              peg$currPos = s0;
              s0 = peg$FAILED;
            }
          } else {
            peg$currPos = s0;
            s0 = peg$FAILED;
          }
          if (s0 === peg$FAILED) {
            s0 = peg$currPos;
            if (input.substr(peg$currPos, 2) === peg$c34) {
              s1 = peg$c34;
              peg$currPos += 2;
            } else {
              s1 = peg$FAILED;
              if (peg$silentFails === 0) {
                peg$fail(peg$e52);
              }
            }
            if (s1 !== peg$FAILED) {
              s2 = peg$currPos;
              s3 = peg$currPos;
              s4 = peg$parseHEX();
              if (s4 !== peg$FAILED) {
                s5 = peg$parseHEX();
                if (s5 !== peg$FAILED) {
                  s4 = [s4, s5];
                  s3 = s4;
                } else {
                  peg$currPos = s3;
                  s3 = peg$FAILED;
                }
              } else {
                peg$currPos = s3;
                s3 = peg$FAILED;
              }
              if (s3 !== peg$FAILED) {
                s2 = input.substring(s2, peg$currPos);
              } else {
                s2 = s3;
              }
              if (s2 !== peg$FAILED) {
                peg$savedPos = s0;
                s0 = peg$f70(s2);
              } else {
                peg$currPos = s0;
                s0 = peg$FAILED;
              }
            } else {
              peg$currPos = s0;
              s0 = peg$FAILED;
            }
          }
        }
        return s0;
      }
      var nodes = [];
      var inputText = input;
      var depth = 0;
      var MAX_DEPTH = options && options.maxDepth != null ? options.maxDepth : 500;
      function resolveLineCol(off) {
        var line = 1, col = 1;
        for (var i = 0; i < off; i++) {
          if (inputText.charCodeAt(i) === 10) {
            line++;
            col = 1;
          } else {
            col++;
          }
        }
        return { line, column: col };
      }
      function genError(err, off) {
        var pos = resolveLineCol(off);
        var ex = new Error(err);
        ex.line = pos.line;
        ex.column = pos.column;
        throw ex;
      }
      function addNode(node2) {
        nodes.push(node2);
      }
      function node(type, value, off, key) {
        var obj = { type, value, offset: off };
        if (key) obj.key = key;
        return obj;
      }
      function validateDate(dateStr, off) {
        var year = dateStr.charCodeAt(0) * 1e3 + dateStr.charCodeAt(1) * 100 + dateStr.charCodeAt(2) * 10 + dateStr.charCodeAt(3) - 53328;
        var month = (dateStr.charCodeAt(5) - 48) * 10 + dateStr.charCodeAt(6) - 48;
        var day = (dateStr.charCodeAt(8) - 48) * 10 + dateStr.charCodeAt(9) - 48;
        if (month < 1 || month > 12) {
          genError("Invalid date: month " + month + " out of range.", off);
        }
        var maxDays = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
        if (year % 4 === 0 && year % 100 !== 0 || year % 400 === 0) {
          maxDays[1] = 29;
        }
        if (day < 1 || day > maxDays[month - 1]) {
          genError("Invalid date: day " + day + " out of range for month " + month + ".", off);
        }
      }
      function validateTime(timeStr, off) {
        var hour = (timeStr.charCodeAt(0) - 48) * 10 + timeStr.charCodeAt(1) - 48;
        var minute = (timeStr.charCodeAt(3) - 48) * 10 + timeStr.charCodeAt(4) - 48;
        var second = (timeStr.charCodeAt(6) - 48) * 10 + timeStr.charCodeAt(7) - 48;
        if (hour > 23) {
          genError("Invalid time: hour " + hour + " out of range.", off);
        }
        if (minute > 59) {
          genError("Invalid time: minute " + minute + " out of range.", off);
        }
        if (second > 59) {
          genError("Invalid time: second " + second + " out of range.", off);
        }
      }
      function validateOffset(offsetStr, off) {
        if (offsetStr === "Z" || offsetStr === "z") return;
        var hour = (offsetStr.charCodeAt(1) - 48) * 10 + offsetStr.charCodeAt(2) - 48;
        var minute = (offsetStr.charCodeAt(4) - 48) * 10 + offsetStr.charCodeAt(5) - 48;
        if (hour > 23) {
          genError("Invalid offset: hour " + hour + " out of range.", off);
        }
        if (minute > 59) {
          genError("Invalid offset: minute " + minute + " out of range.", off);
        }
      }
      function stripUnderscores(str) {
        return str.indexOf("_") === -1 ? str : str.replace(/_/g, "");
      }
      var MAX_INT64_DIGITS = { 2: 63, 8: 21, 10: 19, 16: 16 };
      var RADIX_PREFIX = { 2: "0b", 8: "0o", 10: "", 16: "0x" };
      function integerNode(radix, text2, off) {
        var digits = stripUnderscores(text2);
        var significant = digits.replace(/^[+-]?0*/, "");
        if (significant.length > MAX_INT64_DIGITS[radix]) {
          genError("Integer literal is outside the 64-bit signed integer range required by TOML.", off);
        }
        return node("Integer", BigInt(RADIX_PREFIX[radix] + digits), off);
      }
      function convertCodePoint(str) {
        var num = parseInt(str, 16);
        if (num !== num || num < 0 || num > 1114111 || num > 55295 && num < 57344) {
          genError("Invalid Unicode escape code: " + str, offset());
        } else {
          return String.fromCodePoint(num);
        }
      }
      peg$result = peg$startRuleFunction();
      const peg$success = peg$result !== peg$FAILED && peg$currPos === input.length;
      function peg$throw() {
        if (peg$result !== peg$FAILED && peg$currPos < input.length) {
          peg$fail(peg$endExpectation());
        }
        throw peg$buildStructuredError(
          peg$maxFailExpected,
          peg$maxFailPos < input.length ? peg$getUnicode(peg$maxFailPos) : null,
          peg$maxFailPos < input.length ? peg$computeLocation(peg$maxFailPos, peg$maxFailPos + 1) : peg$computeLocation(peg$maxFailPos, peg$maxFailPos)
        );
      }
      if (options.peg$library) {
        return (
          /** @type {any} */
          {
            peg$result,
            peg$currPos,
            peg$FAILED,
            peg$maxFailExpected,
            peg$maxFailPos,
            peg$success,
            peg$throw: peg$success ? void 0 : peg$throw
          }
        );
      }
      if (peg$success) {
        return peg$result;
      } else {
        peg$throw();
      }
    }
    module.exports = {
      StartRules: ["start"],
      SyntaxError: peg$SyntaxError,
      parse: peg$parse
    };
  }
});

// node_modules/toml/lib/compiler.js
var require_compiler = __commonJS({
  "node_modules/toml/lib/compiler.js"(exports, module) {
    "use strict";
    var INT64_MIN = -(2n ** 63n);
    var INT64_MAX = 2n ** 63n - 1n;
    var MAX_SAFE = BigInt(Number.MAX_SAFE_INTEGER);
    var MIN_SAFE = BigInt(Number.MIN_SAFE_INTEGER);
    var HEADER_TABLE = "header";
    var IMPLICIT_TABLE = "implicit";
    var DOTTED_TABLE = "dotted";
    var INLINE_TABLE = "inline";
    var TABLE_ARRAY = "table-array";
    function compile(nodes, inputText, options) {
      options = options || {};
      var temporal = null;
      if (options.useTemporal) {
        temporal = options.temporal || (typeof Temporal !== "undefined" ? Temporal : null);
        if (!temporal) {
          throw new Error(
            "The `useTemporal` option was set, but no Temporal implementation is available. Use a runtime with global `Temporal` support, or provide an implementation (e.g. from the `@js-temporal/polyfill` package) via the `temporal` option."
          );
        }
      }
      var containerKinds = /* @__PURE__ */ new WeakMap();
      var data = createTable(HEADER_TABLE);
      var context = data;
      var currentPath = [];
      return reduce(nodes);
      function reduce(nodes2) {
        var node;
        for (var i = 0; i < nodes2.length; i++) {
          node = nodes2[i];
          switch (node.type) {
            case "Assign":
              assign(node);
              break;
            case "ObjectPath":
              setPath(node);
              break;
            case "ArrayPath":
              addTableArray(node);
              break;
          }
        }
        return data;
      }
      function resolveLineCol(off) {
        var line = 1, col = 1;
        for (var i = 0; i < off; i++) {
          if (inputText.charCodeAt(i) === 10) {
            line++;
            col = 1;
          } else {
            col++;
          }
        }
        return { line, column: col };
      }
      function genError(err, off) {
        var pos = resolveLineCol(off);
        var ex = new Error(err);
        ex.line = pos.line;
        ex.column = pos.column;
        throw ex;
      }
      function assign(node) {
        var keys = Array.isArray(node.key) ? node.key : [node.key];
        assignDotted(context, keys, reduceValueNode(node.value), node.offset, currentPath);
      }
      function assignDotted(table, keys, value, off, prefix) {
        for (var i = 0; i < keys.length - 1; i++) {
          var key = keys[i];
          var next = table[key];
          if (next === void 0) {
            next = createTable(DOTTED_TABLE);
            table[key] = next;
          } else {
            var kind = containerKinds.get(next);
            if (kind !== DOTTED_TABLE && kind !== IMPLICIT_TABLE) {
              var path6 = pathKey(prefix.concat(keys.slice(0, i + 1)));
              if (kind === HEADER_TABLE) {
                genError("Cannot use dotted keys to extend table '" + path6 + "' defined elsewhere.", off);
              }
              if (kind === INLINE_TABLE) {
                genError("Cannot extend inline table '" + path6 + "'.", off);
              }
              genError("Cannot redefine existing key '" + path6 + "'.", off);
            }
          }
          table = next;
        }
        var lastKey = keys[keys.length - 1];
        if (table[lastKey] !== void 0) {
          genError("Cannot redefine existing key '" + pathKey(prefix.concat(keys)) + "'.", off);
        }
        table[lastKey] = value;
      }
      function reduceValueNode(node) {
        if (node.type === "Integer") {
          return reduceInteger(node);
        } else if (node.type === "Array") {
          return reduceArray(node.value);
        } else if (node.type === "InlineTable") {
          return reduceInlineTableNode(node.value);
        } else if (temporal) {
          switch (node.type) {
            case "Date":
              return temporal.ZonedDateTime.from(
                truncateFractionalSeconds(node.raw) + node.tz + "[" + (node.tz === "Z" ? "UTC" : node.tz) + "]"
              );
            case "LocalDateTime":
              return temporal.PlainDateTime.from(truncateFractionalSeconds(node.value));
            case "LocalDate":
              return temporal.PlainDate.from(node.value);
            case "LocalTime":
              return temporal.PlainTime.from(truncateFractionalSeconds(node.value));
          }
        }
        return node.value;
      }
      function truncateFractionalSeconds(str) {
        return str.replace(/\.(\d{9})\d+/, ".$1");
      }
      function reduceInteger(node) {
        var value = node.value;
        if (value < INT64_MIN || value > INT64_MAX) {
          genError(
            "Integer " + value + " is outside the 64-bit signed integer range required by TOML.",
            node.offset
          );
        }
        if (options.bigint) {
          return value;
        }
        if (value < MIN_SAFE || value > MAX_SAFE) {
          genError(
            "Integer " + value + " cannot be represented losslessly as a JavaScript number. Use the `bigint` option to parse integers as BigInt values.",
            node.offset
          );
        }
        return Number(value);
      }
      function reduceInlineTableNode(values) {
        var table = createTable(INLINE_TABLE);
        for (var i = 0; i < values.length; i++) {
          var val = values[i];
          if (val.type !== "InlineTableValue") continue;
          var keys = Array.isArray(val.key) ? val.key : [val.key];
          assignDotted(table, keys, reduceValueNode(val.value), val.offset, []);
        }
        return table;
      }
      function setPath(node) {
        var path6 = node.value;
        var off = node.offset;
        var parent = resolveParentTable(path6, off);
        var name = path6[path6.length - 1];
        var table = parent[name];
        if (table === void 0) {
          table = createTable(HEADER_TABLE);
          parent[name] = table;
        } else if (containerKinds.get(table) === IMPLICIT_TABLE) {
          containerKinds.set(table, HEADER_TABLE);
        } else {
          genError("Cannot redefine existing key '" + pathKey(path6) + "'.", off);
        }
        context = table;
        currentPath = path6;
      }
      function addTableArray(node) {
        var path6 = node.value;
        var off = node.offset;
        var parent = resolveParentTable(path6, off);
        var name = path6[path6.length - 1];
        var tableArray = parent[name];
        if (tableArray === void 0) {
          tableArray = createTableArray();
          parent[name] = tableArray;
        } else if (containerKinds.get(tableArray) !== TABLE_ARRAY) {
          if (Array.isArray(tableArray)) {
            genError("Cannot append to statically defined array '" + pathKey(path6) + "'.", off);
          }
          genError("Cannot redefine existing key '" + pathKey(path6) + "'.", off);
        }
        var table = createTable(HEADER_TABLE);
        tableArray.push(table);
        context = table;
        currentPath = path6;
      }
      function resolveParentTable(path6, off) {
        var table = data;
        for (var i = 0; i < path6.length - 1; i++) {
          var key = path6[i];
          var next = table[key];
          if (next === void 0) {
            next = createTable(IMPLICIT_TABLE);
            table[key] = next;
          }
          var kind = containerKinds.get(next);
          if (kind === TABLE_ARRAY) {
            next = next[next.length - 1];
          } else if (kind === void 0 || kind === INLINE_TABLE) {
            genError("Cannot redefine existing key '" + pathKey(path6.slice(0, i + 1)) + "'.", off);
          }
          table = next;
        }
        return table;
      }
      function reduceArray(array) {
        return array.map(reduceValueNode);
      }
      function createTable(kind) {
        var table = /* @__PURE__ */ Object.create(null);
        containerKinds.set(table, kind);
        return table;
      }
      function createTableArray() {
        var tableArray = [];
        containerKinds.set(tableArray, TABLE_ARRAY);
        return tableArray;
      }
      function pathKey(keys) {
        return keys.map(quoteDottedString).join(".");
      }
      function quoteDottedString(str) {
        if (str.indexOf(".") > -1) {
          return '"' + str + '"';
        } else {
          return str;
        }
      }
    }
    module.exports = {
      compile
    };
  }
});

// node_modules/toml/index.js
var require_toml = __commonJS({
  "node_modules/toml/index.js"(exports, module) {
    var parser = require_parser();
    var compiler = require_compiler();
    module.exports = {
      parse: function(input, options) {
        var str = input.toString();
        var nodes = parser.parse(str, options);
        return compiler.compile(nodes, str, options);
      }
    };
  }
});

// src/entrypoints/evaluate-pull-request.ts
import { appendFileSync, readFileSync as readFileSync3 } from "node:fs";
import { randomUUID } from "node:crypto";

// src/lib/compare-strings.ts
function compareStrings(a, b) {
  return a.localeCompare(b, "en");
}

// src/lib/approval-signal.ts
var APPROVAL_MARKER_PREFIX = "<!-- dependabot-automation:approval ";
var APPROVAL_CHECKED_AT_SLACK_MS = 5 * 60 * 1e3;
var UNAPPLIED_COOLDOWN_NOTICE = "Cooldown could not be applied because no publication date was available from the registry.";
var VERIFIED_REBUILD_STATUS = "verified-rebuild";
function isDependencyUpdate(value) {
  return typeof value === "object" && value !== null && typeof value.dependencyName === "string";
}
function parseUpdatedDependencies(updatedDependenciesJson2) {
  if (!updatedDependenciesJson2) {
    return null;
  }
  let parsed;
  try {
    parsed = JSON.parse(updatedDependenciesJson2);
  } catch {
    return null;
  }
  if (!Array.isArray(parsed) || parsed.length === 0 || parsed.some((entry) => !isDependencyUpdate(entry))) {
    return null;
  }
  return parsed;
}
function keyPart(value) {
  if (typeof value === "string") {
    return value;
  }
  return value === void 0 || value === null ? "" : JSON.stringify(value) ?? "";
}
function buildDependencyKey(updatedDependencies, imageKeys = []) {
  const dependencies = Array.isArray(updatedDependencies) ? updatedDependencies : parseUpdatedDependencies(updatedDependencies);
  if (!dependencies || dependencies.length === 0) {
    return null;
  }
  const entries = dependencies.map((dep) => `${dep.dependencyName}:${keyPart(dep.prevVersion)}:${keyPart(dep.newVersion)}`).sort(compareStrings);
  const key = entries.join(",");
  return imageKeys.length > 0 ? `${key}|${imageKeys.join(",")}` : key;
}
function getApprovalCheckedAt(payload, comment) {
  if (typeof payload?.checkedAt !== "string") {
    return null;
  }
  const payloadMs = Date.parse(payload.checkedAt);
  if (Number.isNaN(payloadMs)) {
    return null;
  }
  if (typeof comment?.created_at === "string") {
    const createdMs = Date.parse(comment.created_at);
    if (!Number.isNaN(createdMs) && payloadMs < createdMs - APPROVAL_CHECKED_AT_SLACK_MS) {
      return comment.created_at;
    }
  }
  return payload.checkedAt;
}
function imagePartOfKey(dependencyKey2) {
  const separator = dependencyKey2.lastIndexOf("|");
  return separator === -1 ? "" : dependencyKey2.slice(separator + 1);
}
function namesSameContent(recordedKey, dependencyKey2) {
  if (!recordedKey || !dependencyKey2) {
    return false;
  }
  const images = imagePartOfKey(dependencyKey2);
  return recordedKey === dependencyKey2 || images !== "" && imagePartOfKey(recordedKey) === images;
}
function isSameUpdate({ existingPayload, sha, dependencyKey: dependencyKey2, verifiedRebuild: verifiedRebuild2 = false, versionsCorrected: versionsCorrected2 = false }) {
  const sameHead = existingPayload?.sha === sha && (!versionsCorrected2 || namesSameContent(existingPayload.dependencyKey, dependencyKey2));
  const sameApprovedVersions = Boolean(dependencyKey2) && existingPayload?.dependencyKey === dependencyKey2 && existingPayload?.status === "approved";
  if (verifiedRebuild2) {
    return existingPayload?.status === "approved" && existingPayload.dependencyFileStatus === VERIFIED_REBUILD_STATUS && (sameHead || sameApprovedVersions);
  }
  return sameHead || sameApprovedVersions;
}
function resolveApprovalCheckedAt({
  existingPayload,
  existingComment,
  sha,
  dependencyKey: dependencyKey2 = null,
  verifiedRebuild: verifiedRebuild2 = false,
  versionsCorrected: versionsCorrected2 = false,
  fallbackCheckedAt = (/* @__PURE__ */ new Date()).toISOString()
}) {
  const checkedAt2 = getApprovalCheckedAt(existingPayload, existingComment);
  if (checkedAt2 && isSameUpdate({ existingPayload, sha, dependencyKey: dependencyKey2, verifiedRebuild: verifiedRebuild2, versionsCorrected: versionsCorrected2 })) {
    return checkedAt2;
  }
  return fallbackCheckedAt;
}
function hasUnappliedCooldownNotice(body) {
  if (typeof body !== "string") {
    return false;
  }
  const text = body.replace(/^[ \t]*>[ \t]?/gm, "").replace(/\s+/g, " ").toLowerCase();
  return text.includes(UNAPPLIED_COOLDOWN_NOTICE.toLowerCase());
}
function parseWholeDays(raw, input, fallback) {
  const value = (raw ?? "").trim();
  if (value === "") {
    return fallback;
  }
  const days = /^\d+$/.test(value) ? Number.parseInt(value, 10) : Number.NaN;
  if (!Number.isSafeInteger(days)) {
    throw new TypeError(`${input} must be a whole number of days, got "${value}"`);
  }
  return days;
}
function parseQuarantineDays(raw) {
  return parseWholeDays(raw, "quarantine-days", 3);
}
function parseFallbackCooldownDays(raw) {
  return parseWholeDays(raw, "fallback-cooldown-days", 3);
}
function parseDigestOnlyExtraDays(raw) {
  return parseWholeDays(raw, "digest-only-extra-days", 2);
}
function getApprovalCooldownDays(payload) {
  const value = payload?.cooldownDays;
  if (value === void 0) {
    return 0;
  }
  return typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : null;
}
function recordedRebuildDays(payload) {
  const value = payload?.rebuildDays;
  return typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : 0;
}
function requiredApprovalAgeDays({ quarantineDays: quarantineDays2, cooldownDays: cooldownDays2 }) {
  return quarantineDays2 + cooldownDays2;
}
function resolveApprovalCooldownDays({
  existingPayload,
  sha,
  dependencyKey: dependencyKey2 = null,
  verifiedRebuild: verifiedRebuild2 = false,
  versionsCorrected: versionsCorrected2 = false,
  detectedCooldownDays
}) {
  if (!isSameUpdate({ existingPayload, sha, dependencyKey: dependencyKey2, verifiedRebuild: verifiedRebuild2, versionsCorrected: versionsCorrected2 })) {
    return detectedCooldownDays;
  }
  const recordedDays = getApprovalCooldownDays(existingPayload) ?? 0;
  const rebuildDays2 = verifiedRebuild2 ? 0 : Math.min(recordedRebuildDays(existingPayload), recordedDays);
  return Math.max(recordedDays - rebuildDays2, detectedCooldownDays);
}
function buildApprovalComment({
  status,
  sha,
  reason: reason2,
  packageEcosystem: packageEcosystem2,
  updateType: updateType2,
  dependencyFileStatus,
  lockfileStatus,
  dependencyKey: dependencyKey2 = null,
  checkedAt: checkedAt2 = (/* @__PURE__ */ new Date()).toISOString(),
  cooldownDays: cooldownDays2 = 0,
  rebuildDays: rebuildDays2 = 0,
  notes = [],
  details = []
}) {
  const resolvedDependencyFileStatus = dependencyFileStatus || lockfileStatus || "skipped";
  const resolvedLockfileStatus = lockfileStatus || resolvedDependencyFileStatus;
  const digestOnlyDays = Math.min(rebuildDays2, cooldownDays2);
  const missedCooldownDays = cooldownDays2 - digestOnlyDays;
  const payload = JSON.stringify({
    status,
    sha,
    reason: reason2,
    packageEcosystem: packageEcosystem2,
    updateType: updateType2,
    dependencyFileStatus: resolvedDependencyFileStatus,
    lockfileStatus: resolvedLockfileStatus,
    dependencyKey: dependencyKey2,
    checkedAt: checkedAt2,
    // Only written when set, so every other approval keeps its earlier shape.
    ...cooldownDays2 > 0 ? { cooldownDays: cooldownDays2 } : {},
    ...digestOnlyDays > 0 ? { rebuildDays: digestOnlyDays } : {}
  });
  const humanStatus = status === "approved" ? "approved" : "not approved";
  return [
    `${APPROVAL_MARKER_PREFIX}${payload} -->`,
    "",
    `Dependabot auto-merge evaluation for \`${sha}\`: ${humanStatus}.`,
    "",
    `- Status: \`${status}\``,
    `- Head SHA: \`${sha}\``,
    `- Reason: \`${reason2}\``,
    `- Ecosystem: \`${packageEcosystem2 || "unknown"}\``,
    `- Update type: \`${updateType2 || "unknown"}\``,
    `- Dependency file status: \`${resolvedDependencyFileStatus}\``,
    `- Lockfile status: \`${resolvedLockfileStatus}\``,
    `- Checked at: \`${checkedAt2}\``,
    ...missedCooldownDays > 0 ? [`- Cooldown: not applied by Dependabot, \`${missedCooldownDays}\` day(s) added before the quarantine`] : [],
    ...digestOnlyDays > 0 ? [`- Digest-only update: \`${digestOnlyDays}\` day(s) added before the quarantine`] : [],
    ...notes,
    ...details.length > 0 ? ["", ...details] : []
  ].join("\n");
}
function parseApprovalComment(body) {
  if (typeof body !== "string" || !body.startsWith(APPROVAL_MARKER_PREFIX)) {
    return null;
  }
  const suffix = " -->";
  const endIndex = body.indexOf(suffix, APPROVAL_MARKER_PREFIX.length);
  if (endIndex === -1) {
    return null;
  }
  try {
    return JSON.parse(body.slice(APPROVAL_MARKER_PREFIX.length, endIndex));
  } catch {
    return null;
  }
}

// src/lib/compare-changed-files.ts
import { existsSync, readFileSync } from "node:fs";
import path2 from "node:path";

// src/lib/pr-changes.ts
import { execFileSync } from "node:child_process";
import path from "node:path";
var NPM_AND_YARN_BASENAMES = /* @__PURE__ */ new Set([
  "package.json",
  "package-lock.json",
  "npm-shrinkwrap.json",
  "yarn.lock",
  "pnpm-lock.yaml"
]);
var DOCKER_COMPOSE_FILENAME = /^(?:docker-)?compose(?:-\w+)?(?:\.[\w-]+)?\.ya?ml$/i;
function normalizePath(filePath) {
  return filePath.replaceAll("\\", "/");
}
function hasYamlExtension(filePath) {
  return /\.ya?ml$/i.test(filePath);
}
function hasJsonExtension(filePath) {
  return /\.jsonc?$/i.test(filePath);
}
function isDockerfile(filePath) {
  const basename = path.basename(filePath);
  return basename === "Dockerfile" || basename.startsWith("Dockerfile.") || basename.endsWith(".Dockerfile") || basename === "Containerfile" || basename.startsWith("Containerfile.") || basename.endsWith(".Containerfile");
}
function isDockerComposeFile(filePath) {
  return DOCKER_COMPOSE_FILENAME.test(path.basename(filePath));
}
function isNpmAndYarnFile(filePath) {
  return NPM_AND_YARN_BASENAMES.has(path.basename(filePath));
}
function isUvFile(filePath) {
  const basename = path.basename(normalizePath(filePath));
  return basename === "pyproject.toml" || basename === "uv.lock";
}
function isPipRequirementsFile(filePath) {
  const normalized = normalizePath(filePath);
  const basename = path.basename(normalized).toLowerCase();
  if (!/\.(txt|in)$/i.test(basename)) {
    return false;
  }
  if (normalized.startsWith("requirements/") || normalized.includes("/requirements/")) {
    return true;
  }
  return /^requirements.*\.(txt|in)$/i.test(basename) || /^.+-requirements\.(txt|in)$/i.test(basename) || /^constraints.*\.(txt|in)$/i.test(basename) || /^.+-constraints\.(txt|in)$/i.test(basename);
}
function isGitHubActionsFile(filePath) {
  const normalized = normalizePath(filePath);
  const basename = path.basename(normalized);
  if (basename === "action.yml" || basename === "action.yaml") {
    return true;
  }
  return normalized.startsWith(".github/workflows/") && hasYamlExtension(normalized);
}
function isDevcontainerFile(filePath) {
  const normalized = normalizePath(filePath);
  const basename = path.basename(normalized);
  const inDevcontainerDir = normalized.startsWith(".devcontainer/") || normalized.includes("/.devcontainer/");
  if (basename === ".devcontainer.json") {
    return true;
  }
  if (basename === "devcontainer.json") {
    return true;
  }
  return inDevcontainerDir && (hasJsonExtension(normalized) || hasYamlExtension(normalized) || isDockerfile(normalized));
}
function isDockerFile(filePath) {
  return isDockerfile(filePath) || isDockerComposeFile(filePath);
}
var ECOSYSTEM_FILE_MATCHERS = /* @__PURE__ */ new Map([
  ["npm_and_yarn", isNpmAndYarnFile],
  ["uv", isUvFile],
  ["pip", isPipRequirementsFile],
  ["github_actions", isGitHubActionsFile],
  ["devcontainers", isDevcontainerFile],
  ["docker", isDockerFile],
  ["docker_compose", isDockerComposeFile]
]);
function runGit(args, cwd = process.cwd()) {
  return execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"]
  });
}
function pathExistsInGitRevision({ revision, filePath, cwd = process.cwd() }) {
  const output = runGit(["ls-tree", "-r", "--name-only", revision, "--", filePath], cwd);
  return output.split("\n").map((line) => normalizePath(line.trim())).includes(normalizePath(filePath));
}
function listChangedFiles({ baseSha, headSha, cwd = process.cwd() }) {
  const output = runGit(["diff", "--name-only", baseSha, headSha], cwd);
  return output.split("\n").map((line) => normalizePath(line.trim())).filter(Boolean);
}
function extractActionOwners(dependencyNames) {
  if (!dependencyNames) {
    return /* @__PURE__ */ new Set();
  }
  return new Set(
    dependencyNames.split(",").map((name) => name.trim()).filter(Boolean).map((name) => name.split("/")[0]).filter(Boolean)
  );
}
function findUnexpectedFiles({ packageEcosystem: packageEcosystem2, changedFiles: changedFiles2 }) {
  const matcher = ECOSYSTEM_FILE_MATCHERS.get(packageEcosystem2);
  if (!matcher) {
    return [...changedFiles2];
  }
  return changedFiles2.filter((filePath) => !matcher(filePath));
}

// src/lib/compare-changed-files.ts
var MAX_ERROR_MESSAGE_LENGTH = 240;
var TRUNCATION_SUFFIX = "...";
function getErrorMessage(error) {
  const message = error instanceof Error ? error.message : String(error);
  const normalized = message.replace(/\s+/g, " ").trim();
  if (normalized.length <= MAX_ERROR_MESSAGE_LENGTH) {
    return normalized;
  }
  return `${normalized.slice(0, MAX_ERROR_MESSAGE_LENGTH - TRUNCATION_SUFFIX.length)}${TRUNCATION_SUFFIX}`;
}
function readChangedFile({ file, baseSha, cwd }) {
  const fullPath = path2.join(cwd, file);
  if (!existsSync(fullPath)) {
    return { error: `${file}:missing-in-head` };
  }
  let baseContent;
  try {
    baseContent = runGit(["show", `${baseSha}:${file}`], cwd);
  } catch (error) {
    if (!pathExistsInGitRevision({ revision: baseSha, filePath: file, cwd })) {
      return { error: `${file}:missing-in-base` };
    }
    return { error: `${file}:git-show-failed:${getErrorMessage(error)}` };
  }
  let headContent;
  try {
    headContent = readFileSync(fullPath, "utf8");
  } catch (error) {
    return { error: `${file}:read-failed:${getErrorMessage(error)}` };
  }
  return { file, baseContent, headContent };
}
function compareChangedFiles({ files, baseSha, cwd, compare }) {
  const newDependencies = [];
  const errors = [];
  for (const file of files) {
    const contents = readChangedFile({ file, baseSha, cwd });
    if ("error" in contents) {
      errors.push(contents.error);
      continue;
    }
    const comparison = compare(contents);
    newDependencies.push(...comparison.newDependencies);
    errors.push(...comparison.errors);
  }
  return { newDependencies, errors };
}

// src/lib/docker-images.ts
var DIGEST = /^sha256:[0-9a-f]{64}$/;
var TAG = /^\w[\w.-]{0,127}$/;
var FIRST_NAME_COMPONENT = /^[A-Za-z0-9]+(?:[._-]+[A-Za-z0-9]+)*(?::\d+)?$/;
var NAME_COMPONENT = /^[a-z0-9]+(?:[._-]+[a-z0-9]+)*$/;
var FROM_LINE = /^(?<before>\s*FROM\s+(?:--platform=\S+\s+)?)(?<image>\S+)(?<after>(?:\s+AS\s+\S+)?\s*)$/i;
var COMPOSE_IMAGE_LINE = /^(?<before>\s*image:\s*(?<quote>["']?))(?<image>[^\s"'#]+)(?<after>\k<quote>\s*(?:#[^\n]*)?)$/;
var DOCKER_HUB = "docker.io";
function isImageName(name) {
  const [first, ...rest] = name.split("/");
  return FIRST_NAME_COMPONENT.test(first) && rest.every((component) => NAME_COMPONENT.test(component));
}
function parseImageReference(token2) {
  let name = token2;
  let tag = null;
  let digest = null;
  const at = name.indexOf("@");
  if (at !== -1) {
    digest = name.slice(at + 1);
    name = name.slice(0, at);
    if (!DIGEST.test(digest)) {
      return null;
    }
  }
  const colon = name.lastIndexOf(":");
  if (colon > name.lastIndexOf("/")) {
    tag = name.slice(colon + 1);
    name = name.slice(0, colon);
    if (!TAG.test(tag)) {
      return null;
    }
  }
  return isImageName(name) ? { name, tag, digest } : null;
}
function formatImageReference({ name, tag, digest }) {
  const tagPart = tag === null ? "" : `:${tag}`;
  const digestPart = digest === null ? "" : `@${digest}`;
  return `${name}${tagPart}${digestPart}`;
}
function parseImageReferenceLine(line) {
  const groups = (FROM_LINE.exec(line) ?? COMPOSE_IMAGE_LINE.exec(line))?.groups;
  if (!groups) {
    return null;
  }
  const reference = parseImageReference(groups.image);
  return reference ? { reference, before: groups.before, after: groups.after } : null;
}
function splitImageName(name) {
  const components = name.split("/");
  const first = components[0];
  const hasDomain = components.length > 1 && (first.includes(".") || first.includes(":") || first === "localhost" || first !== first.toLowerCase());
  if (!hasDomain) {
    return { domain: DOCKER_HUB, path: components };
  }
  const domain = first.toLowerCase();
  return { domain: domain === "index.docker.io" ? DOCKER_HUB : domain, path: components.slice(1) };
}
function normalizeImageName(name) {
  const { domain, path: path6 } = splitImageName(name);
  if (domain === DOCKER_HUB && path6.length === 1) {
    path6.unshift("library");
  }
  return [domain, ...path6].join("/");
}
function isRepositoryName(value) {
  const reference = parseImageReference(value);
  return reference !== null && reference.tag === null && reference.digest === null;
}
function parseTrustedImages(entries) {
  const trusted = { all: false, repositories: /* @__PURE__ */ new Set(), prefixes: [], invalidEntries: [] };
  for (const entry of entries) {
    if (entry === "*") {
      trusted.all = true;
    } else if (entry.endsWith("/*")) {
      const probe = `${entry.slice(0, -2)}/x`;
      if (isRepositoryName(probe)) {
        const { domain, path: path6 } = splitImageName(probe);
        trusted.prefixes.push(`${[domain, ...path6.slice(0, -1)].join("/")}/`);
      } else {
        trusted.invalidEntries.push(entry);
      }
    } else if (isRepositoryName(entry)) {
      trusted.repositories.add(normalizeImageName(entry));
    } else {
      trusted.invalidEntries.push(entry);
    }
  }
  return trusted;
}
function isTrustedImage(name, trusted) {
  if (trusted.all) {
    return true;
  }
  const normalized = normalizeImageName(name);
  return trusted.repositories.has(normalized) || trusted.prefixes.some((prefix) => normalized.startsWith(prefix));
}
function compareImageReferenceFile({ file, baseContent, headContent }) {
  const baseLines = baseContent.split("\n");
  const headLines = headContent.split("\n");
  if (baseLines.length !== headLines.length) {
    return { changes: [], violations: [`${file}:line-count-changed`] };
  }
  const changes = [];
  const violations = [];
  for (const [index, baseLine] of baseLines.entries()) {
    const headLine = headLines[index];
    if (baseLine === headLine) {
      continue;
    }
    const location = `${file}:${index + 1}`;
    const from = parseImageReferenceLine(baseLine);
    const to = parseImageReferenceLine(headLine);
    if (!from || !to) {
      violations.push(`${location}:not-an-image-reference`);
    } else if (from.before !== to.before || from.after !== to.after) {
      violations.push(`${location}:changed-outside-image-reference`);
    } else if (from.reference.name === to.reference.name) {
      changes.push({ file, line: index + 1, from: from.reference, to: to.reference });
    } else {
      violations.push(`${location}:image-name-changed:${from.reference.name}->${to.reference.name}`);
    }
  }
  return { changes, violations };
}
function imageCheckStatus({ errors, invalidTrustedImages, violations, unpinnedImages, digestOnlyUpdates, changes, untrustedImages }) {
  if (errors.length > 0) {
    return "error";
  }
  if (invalidTrustedImages.length > 0) {
    return "invalid-trusted-images";
  }
  if (violations.length > 0) {
    return "unexpected-image-change";
  }
  if (unpinnedImages.length > 0) {
    return "unpinned-image";
  }
  if (digestOnlyUpdates.length > 0) {
    return "digest-only-update";
  }
  if (changes.length === 0) {
    return "no-image-changes";
  }
  if (untrustedImages.length > 0) {
    return "untrusted-image";
  }
  return "clear";
}
function describeChange(change) {
  return `${change.file}:${change.line}: ${formatImageReference(change.to)}`;
}
function resolveImageStatus(result, isVerified) {
  return imageCheckStatus({
    ...result,
    digestOnlyUpdates: result.digestOnlyChanges.filter((change) => !isVerified(change)).map(describeChange)
  });
}
function imageDigestKeys(changes) {
  return [...new Set(changes.map(({ to }) => `${normalizeImageName(to.name)}:${to.tag ?? ""}@${to.digest ?? ""}`))].sort(compareStrings);
}
function checkChangedImageReferences({ baseSha, changedFiles: changedFiles2, trustedImages, cwd = process.cwd() }) {
  const trusted = parseTrustedImages(trustedImages);
  const changes = [];
  const violations = [];
  const errors = [];
  for (const file of changedFiles2) {
    const contents = readChangedFile({ file, baseSha, cwd });
    if ("error" in contents) {
      errors.push(contents.error);
      continue;
    }
    const comparison = compareImageReferenceFile(contents);
    changes.push(...comparison.changes);
    violations.push(...comparison.violations);
  }
  const unpinnedImages = changes.filter((change) => change.to.digest === null).map(describeChange);
  const digestOnlyChanges = changes.filter((change) => change.from.tag === change.to.tag);
  const digestOnlyUpdates = digestOnlyChanges.map(describeChange);
  const untrustedImages = [...new Set(
    changes.filter((change) => !isTrustedImage(change.to.name, trusted)).map((change) => normalizeImageName(change.to.name))
  )].sort(compareStrings);
  const result = {
    changes,
    errors,
    invalidTrustedImages: trusted.invalidEntries,
    violations,
    unpinnedImages,
    digestOnlyUpdates,
    digestOnlyChanges,
    untrustedImages
  };
  const status = imageCheckStatus(result);
  return { ok: status === "clear", status, ...result };
}

// src/lib/github.ts
var API_VERSION = "2022-11-28";
var USER_AGENT = "cmiic-dependabot-automation";
function parseCsvList(raw) {
  return String(raw ?? "").split(",").map((value) => value.trim()).filter(Boolean);
}
function calculateAgeDays(createdAt, now = Date.now()) {
  const createdTs = Date.parse(createdAt);
  if (Number.isNaN(createdTs)) {
    throw new TypeError(`Invalid created_at timestamp: ${createdAt}`);
  }
  return Math.floor((now - createdTs) / 864e5);
}
var GitHubRequestError = class extends Error {
  status;
  data;
  constructor(message, status, data) {
    super(message);
    this.name = "GitHubRequestError";
    this.status = status;
    this.data = data;
  }
};
var GitHubClient = class {
  token;
  serverUrl;
  graphqlUrl;
  owner;
  repo;
  constructor({
    token: token2,
    repository = process.env.GITHUB_REPOSITORY,
    serverUrl = process.env.GITHUB_API_URL || "https://api.github.com",
    graphqlUrl = process.env.GITHUB_GRAPHQL_URL
  }) {
    if (!token2) {
      throw new Error("Missing GitHub token");
    }
    if (!repository?.includes("/")) {
      throw new Error(`Invalid GITHUB_REPOSITORY value: ${repository}`);
    }
    this.token = token2;
    this.serverUrl = serverUrl.replace(/\/$/, "");
    this.graphqlUrl = (graphqlUrl || `${this.serverUrl}/graphql`).replace(/\/$/, "");
    const [owner, repo] = repository.split("/", 2);
    if (!owner || !repo) {
      throw new Error(`Invalid GITHUB_REPOSITORY value: ${repository}`);
    }
    this.owner = owner;
    this.repo = repo;
  }
  async request(method, path6, body) {
    const response = await fetch(`${this.serverUrl}${path6}`, {
      method,
      headers: {
        "Accept": "application/vnd.github+json",
        "Authorization": `Bearer ${this.token}`,
        "Content-Type": "application/json",
        "User-Agent": USER_AGENT,
        "X-GitHub-Api-Version": API_VERSION
      },
      body: body === void 0 ? void 0 : JSON.stringify(body)
    });
    const text = await response.text();
    const data = text ? JSON.parse(text) : null;
    if (!response.ok) {
      throw new GitHubRequestError(`${method} ${path6} failed with ${response.status}`, response.status, data);
    }
    return data;
  }
  async graphql(query, variables) {
    const response = await fetch(this.graphqlUrl, {
      method: "POST",
      headers: {
        "Accept": "application/vnd.github+json",
        "Authorization": `Bearer ${this.token}`,
        "Content-Type": "application/json",
        "User-Agent": USER_AGENT,
        "X-GitHub-Api-Version": API_VERSION
      },
      body: JSON.stringify({ query, variables })
    });
    const payload = await response.json();
    if (!response.ok || payload.errors?.length) {
      throw new GitHubRequestError("GraphQL request failed", response.status, payload);
    }
    return payload.data;
  }
  async enablePullRequestAutoMerge({ pullRequestId, mergeMethod }) {
    const data = await this.graphql(
      `
        mutation EnablePullRequestAutoMerge($pullRequestId: ID!, $mergeMethod: PullRequestMergeMethod!) {
          enablePullRequestAutoMerge(input: { pullRequestId: $pullRequestId, mergeMethod: $mergeMethod }) {
            pullRequest {
              number
            }
          }
        }
      `,
      {
        pullRequestId,
        mergeMethod
      }
    );
    return data.enablePullRequestAutoMerge.pullRequest;
  }
  async disablePullRequestAutoMerge(pullRequestId) {
    const data = await this.graphql(
      `
        mutation DisablePullRequestAutoMerge($pullRequestId: ID!) {
          disablePullRequestAutoMerge(input: { pullRequestId: $pullRequestId }) {
            pullRequest {
              number
            }
          }
        }
      `,
      {
        pullRequestId
      }
    );
    return data.disablePullRequestAutoMerge.pullRequest;
  }
  async mergePullRequest(number, mergeMethod, sha) {
    return this.request("PUT", `/repos/${this.owner}/${this.repo}/pulls/${number}/merge`, {
      merge_method: mergeMethod.toLowerCase(),
      sha
    });
  }
  async getViewerLogin() {
    const data = await this.graphql("query { viewer { login } }", {});
    return data.viewer.login;
  }
  async listPullRequestReviews(number) {
    const items = [];
    for (let page = 1; ; page += 1) {
      const pageItems = await this.request(
        "GET",
        `/repos/${this.owner}/${this.repo}/pulls/${number}/reviews?per_page=100&page=${page}`
      );
      items.push(...pageItems);
      if (pageItems.length < 100) {
        return items;
      }
    }
  }
  async approvePullRequest(number, sha) {
    return this.request("POST", `/repos/${this.owner}/${this.repo}/pulls/${number}/reviews`, {
      commit_id: sha,
      event: "APPROVE",
      body: "Dependabot Automation: the policy evaluation approved this commit and its quarantine, including any fallback cooldown, has passed."
    });
  }
  async listOpenPullRequests() {
    const items = [];
    for (let page = 1; ; page += 1) {
      const pageItems = await this.request(
        "GET",
        `/repos/${this.owner}/${this.repo}/pulls?state=open&per_page=100&page=${page}`
      );
      items.push(...pageItems);
      if (pageItems.length < 100) {
        break;
      }
    }
    return items;
  }
  async getPullRequest(number) {
    return this.request("GET", `/repos/${this.owner}/${this.repo}/pulls/${number}`);
  }
  // The message of the pull request's first commit: the one Dependabot wrote,
  // and the one dependabot/fetch-metadata reads its metadata from. Null when
  // the pull request has no commits to list.
  async getFirstCommitMessage(number) {
    const commits = await this.request(
      "GET",
      `/repos/${this.owner}/${this.repo}/pulls/${number}/commits?per_page=1`
    );
    const message = commits[0]?.commit?.message;
    return typeof message === "string" ? message : null;
  }
  async listIssueComments(issueNumber) {
    const items = [];
    for (let page = 1; ; page += 1) {
      const pageItems = await this.request(
        "GET",
        `/repos/${this.owner}/${this.repo}/issues/${issueNumber}/comments?per_page=100&page=${page}`
      );
      items.push(...pageItems);
      if (pageItems.length < 100) {
        break;
      }
    }
    return items;
  }
  async createIssueComment(issueNumber, body) {
    return this.request("POST", `/repos/${this.owner}/${this.repo}/issues/${issueNumber}/comments`, {
      body
    });
  }
  async updateIssueComment(commentId, body) {
    return this.request("PATCH", `/repos/${this.owner}/${this.repo}/issues/comments/${commentId}`, {
      body
    });
  }
};

// src/lib/bookkeeping-files.ts
var SHADOW_LAST_CHANGE = 2;
var DAYS = /^\d*$/;
function sameShadowAccounts(before, after) {
  const oldLines = before.toString("latin1").split("\n");
  const newLines = after.toString("latin1").split("\n");
  return oldLines.length === newLines.length && oldLines.every((line, index) => {
    const oldFields = line.split(":");
    const newFields = newLines[index].split(":");
    return oldFields.length === newFields.length && oldFields.every((field, position) => field === newFields[position] || position === SHADOW_LAST_CHANGE && DAYS.test(field) && DAYS.test(newFields[position]));
  });
}
var CACHE_MAGIC = Buffer.from("glibc-ld.so.cache1.1", "latin1");
var CACHE_HEADER_BYTES = 48;
var EXTENSION_OFFSET_FIELD = 32;
var EXTENSION_MAGIC = 3936625012;
var SECTION_BYTES = 16;
var MAX_SECTIONS = 16;
var GENERATOR_TAG = 0;
function locateGeneratorWith(cache, read) {
  const directory = read(EXTENSION_OFFSET_FIELD);
  if (directory < CACHE_HEADER_BYTES || directory + 8 > cache.length || read(directory) !== EXTENSION_MAGIC) {
    return null;
  }
  const count = read(directory + 4);
  const end = directory + 8 + count * SECTION_BYTES;
  if (count > MAX_SECTIONS || end > cache.length) {
    return null;
  }
  const generators = [];
  for (let section = directory + 8; section < end; section += SECTION_BYTES) {
    if (read(section) === GENERATOR_TAG && read(section + 8) >= end && read(section + 8) + read(section + 12) === cache.length) {
      generators.push({ start: read(section + 8), sizeField: section + 12 });
    }
  }
  return generators.length === 1 ? generators[0] : null;
}
function locateGenerator(cache) {
  if (cache.length < CACHE_HEADER_BYTES || !cache.subarray(0, CACHE_MAGIC.length).equals(CACHE_MAGIC)) {
    return null;
  }
  return locateGeneratorWith(cache, (offset) => cache.readUInt32LE(offset)) ?? locateGeneratorWith(cache, (offset) => cache.readUInt32BE(offset));
}
function withoutGenerator(cache, generator) {
  const copy = Buffer.from(cache.subarray(0, generator.start));
  copy.fill(0, generator.sizeField, generator.sizeField + 4);
  return copy;
}
function sameLibraryCache(before, after) {
  const oldGenerator = locateGenerator(before);
  const newGenerator = locateGenerator(after);
  return oldGenerator !== null && newGenerator !== null && oldGenerator.start === newGenerator.start && oldGenerator.sizeField === newGenerator.sizeField && withoutGenerator(before, oldGenerator).equals(withoutGenerator(after, newGenerator));
}

// src/lib/tar-entries.ts
import { createHash } from "node:crypto";
import { Readable, pipeline } from "node:stream";
import { createGunzip } from "node:zlib";
var TarError = class extends Error {
};
var BLOCK = 512;
var MAX_METADATA_BYTES = 1024 * 1024;
var DEFAULT_LIMITS = {
  maxUncompressedBytes: 8 * 1024 * 1024 * 1024,
  maxEntries: 1e6
};
var XATTR_PREFIXES = ["SCHILY.xattr.", "LIBARCHIVE.xattr."];
var INERT_GLOBAL_RECORDS = /* @__PURE__ */ new Set(["comment", "mtime", "atime", "ctime"]);
var ENTRY_TYPES = {
  "0": "file",
  "\0": "file",
  "7": "file",
  "1": "hardlink",
  "2": "symlink",
  "3": "char-device",
  "4": "block-device",
  "5": "directory",
  "6": "fifo"
};
var ByteReader = class {
  iterator;
  maxBytes;
  chunk = new Uint8Array(0);
  offset = 0;
  consumed = 0;
  constructor(source, maxBytes) {
    this.iterator = source[Symbol.asyncIterator]();
    this.maxBytes = maxBytes;
  }
  async fill() {
    while (this.offset >= this.chunk.length) {
      const next = await this.iterator.next();
      if (next.done) {
        return false;
      }
      this.chunk = next.value;
      this.offset = 0;
    }
    return true;
  }
  count(bytes) {
    this.consumed += bytes;
    if (this.consumed > this.maxBytes) {
      throw new TarError("archive exceeds the uncompressed size limit");
    }
  }
  async consume(length, sink) {
    let remaining = length;
    while (remaining > 0) {
      if (!await this.fill()) {
        throw new TarError("truncated archive");
      }
      const take = Math.min(remaining, this.chunk.length - this.offset);
      sink?.(this.chunk.subarray(this.offset, this.offset + take));
      this.offset += take;
      remaining -= take;
      this.count(take);
    }
  }
  async read(length) {
    const buffer = Buffer.alloc(length);
    let filled = 0;
    await this.consume(length, (piece) => {
      buffer.set(piece, filled);
      filled += piece.length;
    });
    return buffer;
  }
  // Null at a clean end of input, where a header would start.
  async readBlock() {
    return await this.fill() ? this.read(BLOCK) : null;
  }
  // Reads to the end without keeping anything. The source verifies its digest
  // as its last step, so stopping at the end-of-archive marker would skip that.
  async drain() {
    while (await this.fill()) {
      this.count(this.chunk.length - this.offset);
      this.offset = this.chunk.length;
    }
  }
};
function fieldBytes(block, start, length) {
  const field = block.subarray(start, start + length);
  const end = field.indexOf(0);
  return end === -1 ? field : field.subarray(0, end);
}
var UTF8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
function decodeText(bytes) {
  try {
    return UTF8.decode(bytes);
  } catch {
    return Array.from(bytes, (byte) => String.fromCodePoint(byte < 128 ? byte : 56320 + byte)).join("");
  }
}
function parseNumber(block, start, length) {
  const field = block.subarray(start, start + length);
  if ((field[0] & 128) !== 0) {
    let value = BigInt(field[0] & 127);
    for (const byte of field.subarray(1)) {
      value = value << 8n | BigInt(byte);
    }
    if (value > BigInt(Number.MAX_SAFE_INTEGER)) {
      throw new TarError("number out of range");
    }
    return Number(value);
  }
  const text = fieldBytes(block, start, length).toString("latin1").trim();
  if (text === "") {
    return 0;
  }
  if (!/^[0-7]+$/.test(text)) {
    throw new TarError(`invalid number field: ${JSON.stringify(text)}`);
  }
  return Number.parseInt(text, 8);
}
function verifyChecksum(block) {
  let sum = 0;
  for (const [index, byte] of block.entries()) {
    sum += index >= 148 && index < 156 ? 32 : byte;
  }
  if (sum !== parseNumber(block, 148, 8)) {
    throw new TarError("header checksum mismatch");
  }
}
function parsePaxRecords(data) {
  const records = /* @__PURE__ */ new Map();
  let position = 0;
  while (position < data.length) {
    const space = data.indexOf(32, position);
    const length = space === -1 ? Number.NaN : Number(data.subarray(position, space).toString("latin1"));
    if (!Number.isInteger(length) || length <= space - position + 1 || position + length > data.length || data[position + length - 1] !== 10) {
      throw new TarError("invalid pax record");
    }
    const record = data.subarray(space + 1, position + length - 1);
    const equals = record.indexOf(61);
    if (equals === -1) {
      throw new TarError("invalid pax record");
    }
    records.set(decodeText(record.subarray(0, equals)), record.subarray(equals + 1));
    position += length;
  }
  return records;
}
function paxInteger(value, name) {
  const text = value.toString("latin1");
  const parsed = /^\d+$/.test(text) ? Number(text) : Number.NaN;
  if (!Number.isSafeInteger(parsed)) {
    throw new TarError(`invalid pax ${name}: ${JSON.stringify(text)}`);
  }
  return parsed;
}
function noOverrides() {
  return { xattrs: {}, extended: false };
}
function isPending(overrides) {
  return overrides.extended || overrides.path !== void 0 || overrides.linkTarget !== void 0;
}
function nameOnce(overrides, field, value) {
  if (overrides[field] !== void 0) {
    throw new TarError("entry is named by more than one extended header");
  }
  overrides[field] = value;
}
function applyPaxRecords(overrides, records) {
  if (overrides.extended) {
    throw new TarError("entry has more than one pax header");
  }
  overrides.extended = true;
  for (const [key, value] of records) {
    if (key.startsWith("GNU.sparse.")) {
      throw new TarError("unsupported sparse file entry");
    }
    if (key === "path") {
      nameOnce(overrides, "path", decodeText(value));
    } else if (key === "linkpath") {
      nameOnce(overrides, "linkTarget", decodeText(value));
    } else if (key === "size") {
      overrides.size = paxInteger(value, key);
    } else if (key === "uid") {
      overrides.uid = paxInteger(value, key);
    } else if (key === "gid") {
      overrides.gid = paxInteger(value, key);
    } else if (XATTR_PREFIXES.some((prefix) => key.startsWith(prefix))) {
      overrides.xattrs[key] = value.toString("hex");
    }
  }
}
function padding(size) {
  return (BLOCK - size % BLOCK) % BLOCK;
}
async function readMetadata(reader, size) {
  if (size > MAX_METADATA_BYTES) {
    throw new TarError("extended header exceeds the size limit");
  }
  const data = await reader.read(size);
  await reader.consume(padding(size));
  return data;
}
function trimAtNul(data) {
  const end = data.indexOf(0);
  return end === -1 ? data : data.subarray(0, end);
}
function headerPath(block) {
  const name = decodeText(fieldBytes(block, 0, 100));
  const posix = block.subarray(257, 263).toString("latin1") === "ustar\0";
  const prefix = posix ? decodeText(fieldBytes(block, 345, 155)) : "";
  return prefix === "" ? name : `${prefix}/${name}`;
}
function refuseGlobalRecords(records) {
  for (const key of records.keys()) {
    if (!INERT_GLOBAL_RECORDS.has(key)) {
      throw new TarError("global header that changes the entries after it");
    }
  }
}
async function readExtension(reader, flag, size, overrides) {
  if (flag === "x") {
    applyPaxRecords(overrides, parsePaxRecords(await readMetadata(reader, size)));
    return true;
  }
  if (flag === "g") {
    if (isPending(overrides)) {
      throw new TarError("global header between an entry and its extended header");
    }
    refuseGlobalRecords(parsePaxRecords(await readMetadata(reader, size)));
    return true;
  }
  if (flag === "L" || flag === "K") {
    nameOnce(overrides, flag === "L" ? "path" : "linkTarget", decodeText(trimAtNul(await readMetadata(reader, size))));
    return true;
  }
  return false;
}
function deviceNumbers(block, type) {
  return type === "char-device" || type === "block-device" ? `${parseNumber(block, 329, 8)}:${parseNumber(block, 337, 8)}` : "";
}
async function readContent(reader, type, size, keep) {
  if (type !== "file") {
    if (size !== 0) {
      throw new TarError(`${type} entry with content`);
    }
    return { sha256: "" };
  }
  const hash = createHash("sha256");
  const kept = keep && size <= MAX_METADATA_BYTES ? [] : null;
  await reader.consume(size, (piece) => {
    hash.update(piece);
    kept?.push(Uint8Array.from(piece));
  });
  await reader.consume(padding(size));
  return kept === null ? { sha256: hash.digest("hex") } : { sha256: hash.digest("hex"), content: Buffer.concat(kept) };
}
async function readEntry(reader, block, type, overrides, keep) {
  const size = overrides.size ?? parseNumber(block, 124, 12);
  const path6 = overrides.path ?? headerPath(block);
  return {
    ...await readContent(reader, type, size, keep(path6)),
    path: path6,
    type,
    mode: parseNumber(block, 100, 8) & 4095,
    uid: overrides.uid ?? parseNumber(block, 108, 8),
    gid: overrides.gid ?? parseNumber(block, 116, 8),
    linkTarget: overrides.linkTarget ?? decodeText(fieldBytes(block, 157, 100)),
    device: deviceNumbers(block, type),
    size: type === "file" ? size : 0,
    xattrs: overrides.xattrs
  };
}
async function* readTarEntries(source, limits = {}, keep = () => false) {
  const { maxUncompressedBytes, maxEntries } = { ...DEFAULT_LIMITS, ...limits };
  const reader = new ByteReader(source, maxUncompressedBytes);
  let overrides = noOverrides();
  let entries = 0;
  for (; ; ) {
    const block = await reader.readBlock();
    if (block === null || block.every((byte) => byte === 0)) {
      await reader.drain();
      return;
    }
    verifyChecksum(block);
    const flag = String.fromCodePoint(block[156]);
    if (await readExtension(reader, flag, parseNumber(block, 124, 12), overrides)) {
      continue;
    }
    const type = ENTRY_TYPES[flag];
    if (type === void 0) {
      throw new TarError(`unsupported entry type ${JSON.stringify(flag)}`);
    }
    entries += 1;
    if (entries > maxEntries) {
      throw new TarError("archive exceeds the entry limit");
    }
    yield await readEntry(reader, block, type, overrides, keep);
    overrides = noOverrides();
  }
}
async function readGzipLayerEntries(source, limits = {}, keep = () => false) {
  const input = Readable.from(source);
  const gunzip = createGunzip();
  const entries = [];
  pipeline(input, gunzip, () => {
  });
  try {
    for await (const entry of readTarEntries(gunzip, limits, keep)) {
      entries.push(entry);
    }
  } finally {
    input.destroy();
    gunzip.destroy();
  }
  return entries;
}

// src/lib/image-rebuild.ts
var EvidenceError = class extends Error {
};
var SINGLE_PLATFORM = "single manifest";
var NO_PLATFORM = "unknown/unknown";
var PREFERRED_PLATFORM = "linux/amd64";
var DIGEST2 = /^sha256:[0-9a-f]{64}$/;
var CREATED = "org.opencontainers.image.created";
var GZIP_LAYER_TYPES = /* @__PURE__ */ new Set([
  "application/vnd.oci.image.layer.v1.tar+gzip",
  "application/vnd.docker.image.rootfs.diff.tar.gzip"
]);
var SBOM_PREDICATE = "https://spdx.dev/Document";
var MAX_SBOM_BYTES = 32 * 1024 * 1024;
var MAX_LISTED_PATHS = 30;
var MAX_LISTED_PACKAGES = 30;
var MAX_DETAILS_LENGTH = 2e4;
var BOOKKEEPING_FILES = /* @__PURE__ */ new Set([
  "var/cache/ldconfig/aux-cache",
  "var/lib/dpkg/status",
  "var/lib/dpkg/status-old"
]);
var BOOKKEEPING_TREES = ["var/log/"];
var BOOKKEEPING_DIRECTORY_TREES = ["var/cache/debconf/"];
var CHECKED_FILES = /* @__PURE__ */ new Map([
  ["etc/ld.so.cache", sameLibraryCache],
  ["etc/shadow", sameShadowAccounts],
  ["etc/shadow-", sameShadowAccounts]
]);
function asRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? value : null;
}
function asString(value) {
  return typeof value === "string" && value !== "" ? value : null;
}
function shortDigest(digest) {
  return digest === null ? "none" : `${digest.slice(0, 19)}\u2026`;
}
function stableStringify(value) {
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(",")}]`;
  }
  const record = asRecord(value);
  if (record === null) {
    return JSON.stringify(value) ?? "null";
  }
  const members = Object.keys(record).sort(compareStrings).map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`);
  return `{${members.join(",")}}`;
}
function platformKey(platform) {
  const record = asRecord(platform);
  if (record === null) {
    return "unknown";
  }
  const variant = asString(record.variant);
  const osVersion = asString(record["os.version"]);
  const name = [asString(record.os) ?? "unknown", asString(record.architecture) ?? "unknown", ...variant === null ? [] : [variant]].join("/");
  return osVersion === null ? name : `${name}@${osVersion}`;
}
function listPlatforms(top) {
  const list = { single: false, platforms: /* @__PURE__ */ new Map(), attestations: /* @__PURE__ */ new Map(), duplicates: [] };
  if (!Array.isArray(top.body.manifests)) {
    list.single = true;
    list.platforms.set(SINGLE_PLATFORM, top.digest);
    return list;
  }
  for (const item of top.body.manifests) {
    const entry = asRecord(item);
    const digest = asString(entry?.digest);
    if (entry === null || digest === null) {
      throw new EvidenceError("malformed image index");
    }
    const annotations = asRecord(entry.annotations);
    const key = platformKey(entry.platform);
    if (key === NO_PLATFORM && annotations?.["vnd.docker.reference.type"] === "attestation-manifest") {
      const subject = asString(annotations["vnd.docker.reference.digest"]);
      if (subject !== null) {
        list.attestations.set(subject, digest);
      }
      continue;
    }
    if (list.platforms.has(key)) {
      list.duplicates.push(key);
    }
    list.platforms.set(key, digest);
  }
  return list;
}
function layerDescriptors(manifest) {
  if (!Array.isArray(manifest.layers)) {
    throw new EvidenceError("manifest lists no layers");
  }
  return manifest.layers.map((item) => {
    const layer = asRecord(item);
    const digest = asString(layer?.digest);
    if (digest === null) {
      throw new EvidenceError("malformed layer descriptor");
    }
    return { digest, mediaType: asString(layer?.mediaType) ?? "" };
  });
}
async function fetchPlatformImage(registry, repository, digest, top) {
  const manifest = digest === top.digest ? top.body : (await registry.getManifest(repository, digest)).body;
  const configDigest = asString(asRecord(manifest.config)?.digest);
  if (configDigest === null) {
    throw new EvidenceError("manifest names no image config");
  }
  const config = asRecord(await registry.getJson(repository, configDigest));
  if (config === null) {
    throw new EvidenceError("image config is not an object");
  }
  return { manifest, config, layers: layerDescriptors(manifest) };
}
function comparableConfig(config) {
  const runtime = { ...asRecord(config.config) };
  const labels = { ...asRecord(runtime.Labels) };
  delete labels[CREATED];
  runtime.Labels = labels;
  return {
    "os": config.os ?? null,
    "architecture": config.architecture ?? null,
    "variant": config.variant ?? null,
    "os.version": config["os.version"] ?? null,
    "os.features": config["os.features"] ?? null,
    "config": runtime
  };
}
function differingConfigKeys(oldConfig, newConfig) {
  const flatten = (config) => {
    const { config: runtime, ...platform } = comparableConfig(config);
    return { ...platform, ...asRecord(runtime) };
  };
  const before = flatten(oldConfig);
  const after = flatten(newConfig);
  return [.../* @__PURE__ */ new Set([...Object.keys(before), ...Object.keys(after)])].filter((key) => stableStringify(before[key]) !== stableStringify(after[key])).sort(compareStrings);
}
function imageAnnotation(image, key) {
  return asString(asRecord(image.manifest.annotations)?.[key]) ?? asString(asRecord(asRecord(image.config.config)?.Labels)?.[key]);
}
function declaredBase(image) {
  const name = imageAnnotation(image, "org.opencontainers.image.base.name");
  const digest = imageAnnotation(image, "org.opencontainers.image.base.digest");
  if (name === null || digest === null) {
    return "declares no base image name and digest";
  }
  const reference = parseImageReference(name);
  if (reference === null || !DIGEST2.test(digest)) {
    return "declares a base image that cannot be read";
  }
  if (reference.tag === null) {
    return "declares a base image without a tag";
  }
  return { name, repository: normalizeImageName(reference.name), tag: reference.tag, digest };
}
function basePlatform(platform, image) {
  return platform === SINGLE_PLATFORM ? platformKey(image.config) : platform;
}
async function fetchBaseLayers(registry, base, platform) {
  let manifest = await registry.getManifest(base.repository, base.digest);
  if (Array.isArray(manifest.body.manifests)) {
    const digest = listPlatforms(manifest).platforms.get(platform);
    if (digest === void 0) {
      return null;
    }
    manifest = await registry.getManifest(base.repository, digest);
  }
  return layerDescriptors(manifest.body).map((layer) => layer.digest);
}
function startsWith(layers, prefix) {
  return prefix.length <= layers.length && prefix.every((digest, index) => layers[index].digest === digest);
}
function extractionPath(path6) {
  const segments = path6.replace(/^\.?\//, "").replace(/\/$/, "").split("/");
  return segments.some((segment) => segment === "" || segment === "." || segment === "..") ? null : segments.join("/");
}
function isBelowTree(path6, trees) {
  return trees.some((tree) => path6.startsWith(tree) && path6.length > tree.length);
}
function isBookkeepingPath(path6) {
  const normalized = extractionPath(path6);
  return normalized !== null && (BOOKKEEPING_FILES.has(normalized) || CHECKED_FILES.has(normalized) || isBelowTree(normalized, BOOKKEEPING_TREES) || isBelowTree(normalized, BOOKKEEPING_DIRECTORY_TREES));
}
function keepsContent(path6) {
  return CHECKED_FILES.has(extractionPath(path6) ?? "");
}
function isInertEntry(entry) {
  return entry.type === "directory" || entry.type === "file" && (entry.mode & 3657) === 0 && Object.keys(entry.xattrs).length === 0;
}
function isCheckedDifference(check, oldGroup, newGroup) {
  if (oldGroup.length !== 1 || newGroup.length !== 1) {
    return false;
  }
  const [before] = oldGroup;
  const [after] = newGroup;
  return before.content !== void 0 && after.content !== void 0 && isInertEntry(before) && entrySignature({ ...before, size: 0, sha256: "" }) === entrySignature({ ...after, size: 0, sha256: "" }) && check(before.content, after.content);
}
function isBookkeepingDifference(path6, oldGroup, newGroup) {
  const normalized = extractionPath(path6);
  if (normalized === null) {
    return false;
  }
  const entries = [...oldGroup, ...newGroup];
  const check = CHECKED_FILES.get(normalized);
  if (check !== void 0) {
    return isCheckedDifference(check, oldGroup, newGroup);
  }
  if (isBelowTree(normalized, BOOKKEEPING_DIRECTORY_TREES)) {
    return entries.every((entry) => entry.type === "directory");
  }
  return (BOOKKEEPING_FILES.has(normalized) || isBelowTree(normalized, BOOKKEEPING_TREES)) && entries.every((entry) => isInertEntry(entry));
}
function linksIntoBookkeeping(path6, entries) {
  return !isBookkeepingPath(path6) && entries.some((entry) => entry.type === "hardlink" && (extractionPath(entry.linkTarget) === null || isBookkeepingPath(entry.linkTarget)));
}
function isBelowSymlink(path6, symlinks) {
  const segments = (extractionPath(path6) ?? path6).split("/");
  return segments.slice(1).some((_segment, index) => symlinks.has(segments.slice(0, index + 1).join("/")));
}
function entrySignature(entry) {
  return stableStringify([entry.type, entry.mode, entry.uid, entry.gid, entry.linkTarget, entry.device, entry.size, entry.sha256, entry.xattrs]);
}
function groupByPath(entries) {
  const groups = /* @__PURE__ */ new Map();
  for (const entry of entries) {
    const group = groups.get(entry.path);
    if (group) {
      group.push(entry);
    } else {
      groups.set(entry.path, [entry]);
    }
  }
  return groups;
}
function compareLayerEntries(oldEntries, newEntries, symlinks = /* @__PURE__ */ new Set()) {
  for (const entry of [...oldEntries, ...newEntries]) {
    if (entry.type === "symlink") {
      symlinks.add(extractionPath(entry.path) ?? entry.path);
    }
  }
  const before = groupByPath(oldEntries);
  const after = groupByPath(newEntries);
  const comparison = { identical: 0, bookkeeping: [], violations: [], reordered: null };
  for (const path6 of [.../* @__PURE__ */ new Set([...before.keys(), ...after.keys()])].sort(compareStrings)) {
    const oldGroup = before.get(path6) ?? [];
    const newGroup = after.get(path6) ?? [];
    const same = oldGroup.length === newGroup.length && oldGroup.every((entry, index) => entrySignature(entry) === entrySignature(newGroup[index]));
    if (linksIntoBookkeeping(path6, [...oldGroup, ...newGroup])) {
      comparison.violations.push(path6);
    } else if (same) {
      comparison.identical += oldGroup.length;
    } else if (!isBelowSymlink(path6, symlinks) && isBookkeepingDifference(path6, oldGroup, newGroup)) {
      comparison.bookkeeping.push(path6);
    } else {
      comparison.violations.push(path6);
    }
  }
  const differing = /* @__PURE__ */ new Set([...comparison.bookkeeping, ...comparison.violations]);
  const order = (entries) => entries.filter((entry) => !differing.has(entry.path)).map((entry) => entry.path);
  const oldOrder = order(oldEntries);
  comparison.reordered = order(newEntries).find((path6, index) => path6 !== oldOrder[index]) ?? null;
  return comparison;
}
function packageVersions(document) {
  const packages = asRecord(asRecord(document)?.predicate)?.packages;
  const versions = /* @__PURE__ */ new Map();
  for (const item of Array.isArray(packages) ? packages : []) {
    const name = asString(asRecord(item)?.name);
    const version = asString(asRecord(item)?.versionInfo);
    if (name !== null && version !== null) {
      versions.set(name, (versions.get(name) ?? /* @__PURE__ */ new Set()).add(version));
    }
  }
  return new Map([...versions].map(([name, set]) => [name, [...set].sort(compareStrings).join(", ")]));
}
function diffPackages(oldDocument, newDocument) {
  const before = packageVersions(oldDocument);
  const after = packageVersions(newDocument);
  return [.../* @__PURE__ */ new Set([...before.keys(), ...after.keys()])].filter((name) => before.get(name) !== after.get(name)).sort(compareStrings).map((name) => ({ name, from: before.get(name) ?? "absent", to: after.get(name) ?? "absent" }));
}
async function fetchSbom(registry, repository, list, platform) {
  const attestation = list.attestations.get(list.platforms.get(platform) ?? "");
  if (attestation === void 0) {
    return null;
  }
  const manifest = await registry.getManifest(repository, attestation);
  const layers = Array.isArray(manifest.body.layers) ? manifest.body.layers : [];
  const digest = layers.map((layer) => asRecord(layer)).find((layer) => asRecord(layer?.annotations)?.["in-toto.io/predicate-type"] === SBOM_PREDICATE)?.digest;
  return typeof digest === "string" ? registry.getJson(repository, digest, MAX_SBOM_BYTES) : null;
}
async function compareContent({ registry, repository, oldLayers, newLayers, platform }) {
  const symlinks = /* @__PURE__ */ new Set();
  let reordered = null;
  for (const [index, oldLayer] of oldLayers.entries()) {
    const newLayer = newLayers[index];
    if (!GZIP_LAYER_TYPES.has(oldLayer.mediaType) || !GZIP_LAYER_TYPES.has(newLayer.mediaType)) {
      return "unsupported layer format";
    }
    const oldEntries = await readGzipLayerEntries(registry.streamBlob(repository, oldLayer.digest), {}, keepsContent);
    const comparison = compareLayerEntries(
      oldEntries,
      oldLayer.digest === newLayer.digest ? oldEntries : await readGzipLayerEntries(registry.streamBlob(repository, newLayer.digest), {}, keepsContent),
      symlinks
    );
    platform.identicalEntries += oldLayer.digest === newLayer.digest ? 0 : comparison.identical;
    platform.bookkeepingPaths.push(...comparison.bookkeeping);
    platform.otherPaths.push(...comparison.violations);
    reordered ??= comparison.reordered;
  }
  platform.contentCompared = true;
  if (platform.otherPaths.length > 0) {
    return `${platform.otherPaths.length} path(s) differ outside package-manager bookkeeping`;
  }
  return reordered === null ? null : `layer entries come in a different order, first at ${reordered}`;
}
async function comparePlatform({ registry, repository, trusted, evidence, platform, oldImage, newImage }) {
  const fail = (criterion, detail) => {
    evidence.failures.push({ criterion, platform: platform.platform, detail });
  };
  if (stableStringify(comparableConfig(oldImage.config)) !== stableStringify(comparableConfig(newImage.config))) {
    fail("same-config", `changed: ${differingConfigKeys(oldImage.config, newImage.config).join(", ")}`);
  }
  const oldBase = declaredBase(oldImage);
  const newBase = declaredBase(newImage);
  if (typeof newBase === "string") {
    fail("base-declared", `new image ${newBase}`);
    return;
  }
  if (typeof oldBase === "string") {
    fail("base-declared", `old image ${oldBase}`);
    return;
  }
  platform.baseName = newBase.name;
  platform.oldBaseDigest = oldBase.digest;
  platform.newBaseDigest = newBase.digest;
  if (oldBase.repository !== newBase.repository || oldBase.tag !== newBase.tag) {
    fail("base-declared", `base image changed from ${oldBase.name} to ${newBase.name}`);
    return;
  }
  if (!isTrustedImage(newBase.repository, trusted)) {
    fail("base-declared", `base image ${newBase.repository} is not in trusted-images`);
    return;
  }
  const oldBaseLayers = await fetchBaseLayers(registry, oldBase, basePlatform(platform.platform, oldImage));
  const newBaseLayers = await fetchBaseLayers(registry, newBase, basePlatform(platform.platform, newImage));
  if (oldBaseLayers === null || !startsWith(oldImage.layers, oldBaseLayers)) {
    fail("base-genuine", "old image does not start with the layers of its declared base");
    return;
  }
  if (newBaseLayers === null || !startsWith(newImage.layers, newBaseLayers)) {
    fail("base-genuine", "new image does not start with the layers of its declared base");
    return;
  }
  const oldLayers = oldImage.layers.slice(oldBaseLayers.length);
  const newLayers = newImage.layers.slice(newBaseLayers.length);
  platform.layersAboveBase = newLayers.length;
  if (oldLayers.length !== newLayers.length) {
    fail("same-content", `layers above the base changed from ${oldLayers.length} to ${newLayers.length}`);
    return;
  }
  if (evidence.failures.length > 0) {
    return;
  }
  const failure = await compareContent({ registry, repository, oldLayers, newLayers, platform });
  if (failure !== null) {
    fail("same-content", failure);
  }
}
function newPlatformEvidence(platform, oldImage, newImage) {
  return {
    platform,
    oldCreated: imageAnnotation(oldImage, CREATED) ?? asString(oldImage.config.created),
    newCreated: imageAnnotation(newImage, CREATED) ?? asString(newImage.config.created),
    oldRevision: imageAnnotation(oldImage, "org.opencontainers.image.revision"),
    newRevision: imageAnnotation(newImage, "org.opencontainers.image.revision"),
    baseName: null,
    oldBaseDigest: null,
    newBaseDigest: null,
    contentCompared: false,
    layersAboveBase: 0,
    identicalEntries: 0,
    bookkeepingPaths: [],
    otherPaths: []
  };
}
function primaryPlatform(evidence) {
  return evidence.platforms.find((platform) => platform.platform === PREFERRED_PLATFORM) ?? evidence.platforms[0];
}
async function addInformation({ registry, repository, trusted, evidence, oldList, newList }) {
  const primary = primaryPlatform(evidence);
  if (primary === void 0) {
    return;
  }
  try {
    const base = primary.baseName === null ? null : parseImageReference(primary.baseName);
    const baseRepository = base === null ? null : normalizeImageName(base.name);
    if (base?.tag && baseRepository !== null && primary.newBaseDigest !== null && isTrustedImage(baseRepository, trusted)) {
      const current = await registry.resolveTag(baseRepository, base.tag);
      const served = current === primary.newBaseDigest || [...listPlatforms(await registry.getManifest(baseRepository, current)).platforms.values()].includes(primary.newBaseDigest);
      evidence.baseCurrent = served;
    }
  } catch {
    evidence.baseCurrent = null;
  }
  try {
    const oldSbom = await fetchSbom(registry, repository, oldList, primary.platform);
    const newSbom = await fetchSbom(registry, repository, newList, primary.platform);
    if (oldSbom !== null && newSbom !== null) {
      evidence.packageChanges = diffPackages(oldSbom, newSbom);
      evidence.packagePlatform = primary.platform;
    }
  } catch {
    evidence.packageChanges = null;
  }
}
async function gatherEvidence({ change, trusted, registry, evidence }) {
  const { from, to } = change;
  if (from.digest === null || to.digest === null) {
    throw new EvidenceError("the reference is not pinned to a digest on both sides");
  }
  const repository = normalizeImageName(to.name);
  if (to.tag === null) {
    evidence.failures.push({ criterion: "tag-current", platform: null, detail: "the reference has no tag to resolve" });
  } else {
    const current = await registry.resolveTag(repository, to.tag);
    if (current !== to.digest) {
      evidence.failures.push({ criterion: "tag-current", platform: null, detail: `the tag now resolves to ${shortDigest(current)}` });
    }
  }
  const oldTop = await registry.getManifest(repository, from.digest);
  const newTop = await registry.getManifest(repository, to.digest);
  const oldList = listPlatforms(oldTop);
  const newList = listPlatforms(newTop);
  const oldKeys = [...oldList.platforms.keys()].sort(compareStrings);
  const newKeys = [...newList.platforms.keys()].sort(compareStrings);
  if (oldList.single !== newList.single) {
    evidence.failures.push({ criterion: "same-platforms", platform: null, detail: "one side is a single image and the other an image index" });
  } else if (oldList.duplicates.length > 0 || newList.duplicates.length > 0) {
    evidence.failures.push({ criterion: "same-platforms", platform: null, detail: "a platform is listed more than once" });
  } else if (oldKeys.join(",") !== newKeys.join(",")) {
    evidence.failures.push({ criterion: "same-platforms", platform: null, detail: `platforms changed from ${oldKeys.join(", ")} to ${newKeys.join(", ")}` });
  }
  for (const key of newKeys.filter((key2) => oldList.platforms.has(key2))) {
    const oldImage = await fetchPlatformImage(registry, repository, oldList.platforms.get(key) ?? "", oldTop);
    const newImage = await fetchPlatformImage(registry, repository, newList.platforms.get(key) ?? "", newTop);
    const platform = newPlatformEvidence(key, oldImage, newImage);
    evidence.platforms.push(platform);
    await comparePlatform({ registry, repository, trusted, evidence, platform, oldImage, newImage });
  }
  await addInformation({ registry, repository, trusted, evidence, oldList, newList });
}
async function collectRebuildEvidence({ change, trusted, registry }) {
  const evidence = {
    image: formatImageReference({ ...change.to, digest: null }),
    fromDigest: change.from.digest,
    toDigest: change.to.digest,
    verified: false,
    unavailable: null,
    failures: [],
    platforms: [],
    baseCurrent: null,
    packageChanges: null,
    packagePlatform: null
  };
  try {
    await gatherEvidence({ change, trusted, registry, evidence });
  } catch (error) {
    evidence.unavailable = error instanceof Error ? error.message : String(error);
  }
  evidence.verified = evidence.unavailable === null && evidence.failures.length === 0 && evidence.platforms.length > 0 && evidence.platforms.every((platform) => platform.contentCompared);
  return evidence;
}
function inlineCode(value, maxLength = 120) {
  const text = (value ?? "").replaceAll(new RegExp("\\p{Cs}", "gu"), (char) => String.raw`\x` + ((char.codePointAt(0) ?? 0) & 255).toString(16)).replaceAll(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]+/gu, " ").replaceAll("`", "'").replaceAll(/[|@<>]/g, " ").replaceAll(/\s+/g, " ").trim();
  const shown = text.length > maxLength ? `${text.slice(0, maxLength)}\u2026` : text;
  return `\`${shown === "" ? "(empty)" : shown}\``;
}
function listed(values, limit) {
  const shown = values.slice(0, limit).map((value) => inlineCode(value)).join(", ");
  return values.length > limit ? `${shown} and ${values.length - limit} more` : shown;
}
function changed(before, after, format = (value) => inlineCode(value ?? "none")) {
  return before === after ? `${format(after)} (unchanged)` : `${format(before)} \u2192 ${format(after)}`;
}
function groupFailures(failures) {
  const groups = /* @__PURE__ */ new Map();
  for (const { criterion, detail, platform } of failures) {
    const key = `${criterion}
${detail}`;
    const group = groups.get(key) ?? { criterion, detail, platforms: [] };
    if (platform !== null) {
      group.platforms.push(platform);
    }
    groups.set(key, group);
  }
  return [...groups.values()];
}
function verdict(evidence) {
  if (evidence.unavailable !== null) {
    return "evidence unavailable";
  }
  return evidence.verified ? "verified rebuild" : "not verified";
}
function renderDigest(value) {
  return inlineCode(shortDigest(value));
}
function renderFindings(evidence) {
  const lines = evidence.unavailable === null ? [] : [`- No comparison was made: ${inlineCode(evidence.unavailable, 200)}`];
  for (const failure of groupFailures(evidence.failures)) {
    const where = failure.platforms.length === 0 ? "" : ` on ${listed(failure.platforms, 12)}`;
    lines.push(`- Failed ${inlineCode(failure.criterion)}${where}: ${inlineCode(failure.detail, 200)}`);
  }
  return lines;
}
function renderBase(evidence, primary) {
  if (primary.baseName === null) {
    return [];
  }
  let current = "";
  if (evidence.baseCurrent !== null) {
    current = evidence.baseCurrent ? "; the base tag serves the new digest" : "; the base tag no longer serves the new digest";
  }
  return [`- Base ${inlineCode(primary.baseName)}: ${changed(primary.oldBaseDigest, primary.newBaseDigest, renderDigest)}${current}`];
}
function renderContent(evidence) {
  const compared = evidence.platforms.filter((platform) => platform.contentCompared);
  const bookkeeping = [...new Set(evidence.platforms.flatMap((platform) => platform.bookkeepingPaths))].sort(compareStrings);
  const others = [...new Set(evidence.platforms.flatMap((platform) => platform.otherPaths))].sort(compareStrings);
  const lines = [];
  if (compared.length === 0) {
    lines.push("- Files above the base were not compared.");
  } else {
    const identical = compared.reduce((sum, platform) => sum + platform.identicalEntries, 0);
    lines.push(
      `- Files above the base, compared on ${listed(compared.map((platform) => platform.platform), 12)}: ${identical} identical entries in rebuilt layers`,
      `- Package-manager bookkeeping that differs: ${bookkeeping.length === 0 ? "none" : listed(bookkeeping, MAX_LISTED_PATHS)}`
    );
  }
  if (others.length > 0) {
    lines.push(`- Other paths that differ: ${listed(others, MAX_LISTED_PATHS)}`);
  }
  return lines;
}
function renderPackages(evidence) {
  if (evidence.packageChanges === null) {
    return [];
  }
  const shown = evidence.packageChanges.slice(0, MAX_LISTED_PACKAGES);
  const more = evidence.packageChanges.length - shown.length;
  return [
    `- Package changes on ${inlineCode(evidence.packagePlatform)}, from the SBOM the image carries (unsigned, the publisher's own claim):${shown.length === 0 ? " none" : ""}`,
    ...shown.map((change) => `  - ${inlineCode(change.name)}: ${inlineCode(change.from)} \u2192 ${inlineCode(change.to)}`),
    ...more > 0 ? [`  - and ${more} more`] : []
  ];
}
function renderOne(evidence) {
  const lines = [
    `**${inlineCode(evidence.image)}** ${renderDigest(evidence.fromDigest)} \u2192 ${renderDigest(evidence.toDigest)}: ${verdict(evidence)}`,
    "",
    ...renderFindings(evidence)
  ];
  const primary = primaryPlatform(evidence);
  if (primary === void 0) {
    return lines;
  }
  return [
    ...lines,
    `- Built (${inlineCode(primary.platform)}): ${changed(primary.oldCreated, primary.newCreated)}`,
    `- Source revision, as the image states it: ${changed(primary.oldRevision, primary.newRevision)}`,
    ...renderBase(evidence, primary),
    ...renderContent(evidence),
    ...renderPackages(evidence)
  ];
}
function plainText(value, maxLength = 200) {
  return inlineCode(value, maxLength).slice(1, -1);
}
function summarizeFailure(failure) {
  const where = failure.platforms.length === 0 ? "" : ` on ${failure.platforms.map((platform) => plainText(platform)).join(", ")}`;
  return `  failed ${failure.criterion}${where}: ${plainText(failure.detail)}`;
}
function summarizeEvidence(evidence) {
  return evidence.flatMap((item) => [
    `- ${plainText(item.image)}: ${verdict(item)}`,
    ...item.unavailable === null ? [] : [`  no comparison was made: ${plainText(item.unavailable)}`],
    ...groupFailures(item.failures).map((failure) => summarizeFailure(failure))
  ]);
}
function renderEvidence(evidence, notes = []) {
  if (evidence.length === 0 && notes.length === 0) {
    return [];
  }
  const lines = [
    "### Digest-only updates",
    "",
    "New content under an unchanged tag, compared with the content it replaces. Nothing here is signed: the comparison shows whether the new image is the old one rebuilt on a newer base image, not that the base image itself is sound.",
    "",
    ...evidence.flatMap((item) => [...renderOne(item), ""]),
    ...notes.map((note) => `- ${note}`)
  ];
  const text = lines.join("\n").trimEnd();
  return text.length > MAX_DETAILS_LENGTH ? [...text.slice(0, MAX_DETAILS_LENGTH).split("\n").slice(0, -1), "", "_Truncated._"] : text.split("\n");
}
function parseDigestOnlyMode(raw) {
  const value = (raw ?? "").trim();
  if (value === "") {
    return "manual";
  }
  if (value === "manual" || value === "evidence" || value === "verified-rebuild") {
    return value;
  }
  throw new Error(`digest-only-updates must be manual, evidence or verified-rebuild, got "${value}"`);
}
function digestOnlyChangeKey(change) {
  return `${normalizeImageName(change.to.name)}:${change.to.tag ?? ""}@${change.from.digest ?? ""}->${change.to.digest ?? ""}`;
}
async function evaluateDigestOnlyUpdates({ imageResult, mode, trustedImages, registry }) {
  const outcome = { status: imageResult.status, verifiedRebuild: false, evidence: [], details: [] };
  if (mode === "manual" || imageResult.status !== "digest-only-update") {
    return outcome;
  }
  const trusted = parseTrustedImages(trustedImages);
  const byKey = /* @__PURE__ */ new Map();
  const notes = [];
  for (const change of imageResult.digestOnlyChanges) {
    const key = digestOnlyChangeKey(change);
    if (byKey.has(key)) {
      continue;
    }
    if (!isTrustedImage(change.to.name, trusted)) {
      const note = `${inlineCode(formatImageReference({ ...change.to, digest: null }))} is not in \`trusted-images\`; its registry was not contacted.`;
      if (!notes.includes(note)) {
        notes.push(note);
      }
      continue;
    }
    byKey.set(key, await collectRebuildEvidence({ change, trusted, registry }));
  }
  if (mode === "evidence") {
    notes.push("`digest-only-updates` is `evidence`: the comparison is for a reviewer, and no digest-only update is approved on it.");
  }
  outcome.evidence = [...byKey.values()];
  outcome.details = renderEvidence(outcome.evidence, notes);
  if (mode === "verified-rebuild") {
    const status = resolveImageStatus(imageResult, (change) => byKey.get(digestOnlyChangeKey(change))?.verified === true);
    outcome.verifiedRebuild = status === "clear";
    outcome.status = outcome.verifiedRebuild ? VERIFIED_REBUILD_STATUS : status;
  }
  return outcome;
}

// src/lib/image-registry.ts
import { createHash as createHash2 } from "node:crypto";
var RegistryError = class extends Error {
};
var REGISTRIES = {
  "docker.io": {
    api: "registry-1.docker.io",
    tokenUrl: "https://auth.docker.io/token",
    service: "registry.docker.io",
    redirectSuffixes: [".docker.com"],
    // Docker Hub's own blob bucket: some clients are sent there and not to the
    // CDN. Named in full, since a suffix would cover every bucket on S3.
    redirectHosts: ["docker-images-prod.s3.dualstack.us-east-1.amazonaws.com"]
  }
};
var DEFAULT_REGISTRY_LIMITS = {
  requestTimeoutMs: 3e4,
  maxDocumentBytes: 4 * 1024 * 1024,
  maxLayerBytes: 1024 * 1024 * 1024,
  maxTotalBytes: 2 * 1024 * 1024 * 1024,
  deadlineMs: 5 * 6e4,
  maxRequests: 400
};
var MANIFEST_TYPES = [
  "application/vnd.oci.image.index.v1+json",
  "application/vnd.docker.distribution.manifest.list.v2+json",
  "application/vnd.oci.image.manifest.v1+json",
  "application/vnd.docker.distribution.manifest.v2+json"
].join(", ");
var REDIRECT_STATUSES = /* @__PURE__ */ new Set([301, 302, 303, 307, 308]);
var MAX_REDIRECTS = 3;
var DIGEST3 = /^sha256:[0-9a-f]{64}$/;
var TAG2 = /^\w[\w.-]{0,127}$/;
var PATH_COMPONENT = /^[a-z0-9]+(?:[._-]+[a-z0-9]+)*$/;
function describeFailure(error) {
  if (error instanceof Error) {
    return error.name === "TimeoutError" || error.name === "AbortError" ? "timed out" : error.message;
  }
  return String(error);
}
function redirectTarget(host, from, location) {
  const next = new URL(location, from);
  const allowedHost = next.hostname === host.api || host.redirectHosts.includes(next.hostname) || host.redirectSuffixes.some((suffix) => next.hostname.endsWith(suffix));
  if (next.protocol !== "https:" || next.port !== "" || next.username !== "" || next.password !== "" || !allowedHost) {
    throw new RegistryError(`redirect outside the registry refused: ${next.protocol}//${next.host}`);
  }
  return next;
}
var RegistryReader = class {
  limits;
  deadline;
  tokens = /* @__PURE__ */ new Map();
  totalBytes = 0;
  requests = 0;
  constructor(limits = {}) {
    this.limits = { ...DEFAULT_REGISTRY_LIMITS, ...limits };
    this.deadline = AbortSignal.timeout(this.limits.deadlineMs);
  }
  locate(repository) {
    const [domain, ...rest] = repository.split("/");
    const path6 = rest.join("/");
    if (!Object.hasOwn(REGISTRIES, domain)) {
      throw new RegistryError(`registry not supported: ${domain}`);
    }
    if (!path6.split("/").every((component) => PATH_COMPONENT.test(component))) {
      throw new RegistryError(`invalid repository name: ${repository}`);
    }
    return { host: REGISTRIES[domain], path: path6 };
  }
  documentSignal() {
    return AbortSignal.any([this.deadline, AbortSignal.timeout(this.limits.requestTimeoutMs)]);
  }
  async send(url, init) {
    this.requests += 1;
    if (this.requests > this.limits.maxRequests) {
      throw new RegistryError("request limit reached");
    }
    try {
      return await fetch(url, init);
    } catch (error) {
      throw new RegistryError(`request to ${url.hostname} failed: ${describeFailure(error)}`);
    }
  }
  async token(host, path6) {
    const cached = this.tokens.get(path6);
    if (cached !== void 0) {
      return cached;
    }
    const url = new URL(host.tokenUrl);
    url.searchParams.set("service", host.service);
    url.searchParams.set("scope", `repository:${path6}:pull`);
    const response = await this.send(url, { redirect: "error", signal: this.documentSignal() });
    if (!response.ok) {
      throw new RegistryError(`token request failed with status ${response.status}`);
    }
    const body = JSON.parse((await this.readBody(response, this.limits.maxDocumentBytes)).toString("utf8"));
    const token2 = body.token ?? body.access_token;
    if (typeof token2 !== "string" || token2 === "") {
      throw new RegistryError("token response carried no token");
    }
    this.tokens.set(path6, token2);
    return token2;
  }
  // One request. The bearer token goes to the API host and nowhere else.
  async attempt(host, path6, url, init) {
    const headers = init.accept ? { accept: init.accept } : {};
    if (url.hostname === host.api) {
      headers.authorization = `Bearer ${await this.token(host, path6)}`;
    }
    return this.send(url, { method: init.method ?? "GET", headers, redirect: "manual", signal: init.signal });
  }
  // Follows redirects by hand: each hop is checked against the registry's own
  // hosts.
  async request(repository, resource, init) {
    const { host, path: path6 } = this.locate(repository);
    let url = new URL(`https://${host.api}/v2/${path6}/${resource}`);
    let response = await this.attempt(host, path6, url, init);
    if (response.status === 401) {
      await response.body?.cancel();
      this.tokens.delete(path6);
      response = await this.attempt(host, path6, url, init);
    }
    let hops = 0;
    while (REDIRECT_STATUSES.has(response.status)) {
      await response.body?.cancel();
      const location = response.headers.get("location");
      if (hops >= MAX_REDIRECTS || !location) {
        throw new RegistryError(`too many redirects for ${repository}`);
      }
      hops += 1;
      url = redirectTarget(host, url, location);
      response = await this.attempt(host, path6, url, init);
    }
    if (response.ok) {
      return response;
    }
    await response.body?.cancel();
    throw new RegistryError(response.status === 429 ? `rate limited by the registry while reading ${repository}; a later re-run can succeed` : `${resource.split("/")[0]} request for ${repository} failed with status ${response.status}`);
  }
  count(bytes, limit, seen) {
    this.totalBytes += bytes;
    if (seen > limit) {
      throw new RegistryError("response exceeds the size limit");
    }
    if (this.totalBytes > this.limits.maxTotalBytes) {
      throw new RegistryError("download budget exhausted");
    }
  }
  async *chunks(response, limit) {
    if (!response.body) {
      return;
    }
    let seen = 0;
    try {
      for await (const chunk of response.body) {
        seen += chunk.length;
        this.count(chunk.length, limit, seen);
        yield chunk;
      }
    } catch (error) {
      throw error instanceof RegistryError ? error : new RegistryError(`download failed: ${describeFailure(error)}`);
    }
  }
  async readBody(response, limit) {
    const pieces = [];
    for await (const chunk of this.chunks(response, limit)) {
      pieces.push(chunk);
    }
    return Buffer.concat(pieces);
  }
  async readVerified(response, digest, limit) {
    const body = await this.readBody(response, limit);
    if (`sha256:${createHash2("sha256").update(body).digest("hex")}` !== digest) {
      throw new RegistryError(`content does not match ${digest}`);
    }
    return body;
  }
  async resolveTag(repository, tag) {
    if (!TAG2.test(tag)) {
      throw new RegistryError(`invalid tag: ${tag}`);
    }
    const response = await this.request(repository, `manifests/${tag}`, { method: "HEAD", accept: MANIFEST_TYPES, signal: this.documentSignal() });
    const digest = response.headers.get("docker-content-digest") ?? "";
    if (!DIGEST3.test(digest)) {
      throw new RegistryError(`registry reported no digest for ${repository}:${tag}`);
    }
    return digest;
  }
  async getManifest(repository, digest) {
    const body = await this.getDocument(repository, "manifests", digest, MANIFEST_TYPES, this.limits.maxDocumentBytes);
    const mediaType = typeof body.value.mediaType === "string" ? body.value.mediaType : body.contentType;
    return { digest, mediaType, body: body.value };
  }
  async getJson(repository, digest, maxBytes = this.limits.maxDocumentBytes) {
    return (await this.getDocument(repository, "blobs", digest, void 0, maxBytes)).value;
  }
  async getDocument(repository, kind, digest, accept, maxBytes) {
    if (!DIGEST3.test(digest)) {
      throw new RegistryError(`invalid digest: ${digest}`);
    }
    const response = await this.request(repository, `${kind}/${digest}`, { accept, signal: this.documentSignal() });
    const text = (await this.readVerified(response, digest, maxBytes)).toString("utf8");
    let value;
    try {
      value = JSON.parse(text);
    } catch {
      throw new RegistryError(`${digest} is not JSON`);
    }
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
      throw new RegistryError(`${digest} is not a JSON object`);
    }
    return {
      value,
      contentType: (response.headers.get("content-type") ?? "").split(";")[0].trim()
    };
  }
  async *streamBlob(repository, digest) {
    if (!DIGEST3.test(digest)) {
      throw new RegistryError(`invalid digest: ${digest}`);
    }
    const response = await this.request(repository, `blobs/${digest}`, { signal: this.deadline });
    const hash = createHash2("sha256");
    for await (const chunk of this.chunks(response, this.limits.maxLayerBytes)) {
      hash.update(chunk);
      yield chunk;
    }
    if (`sha256:${hash.digest("hex")}` !== digest) {
      throw new RegistryError(`content does not match ${digest}`);
    }
  }
};

// src/lib/lockfiles.ts
import path3 from "node:path";
var LOCKFILE_BASENAMES = /* @__PURE__ */ new Set(["package-lock.json", "npm-shrinkwrap.json"]);
var UNSUPPORTED_LOCKFILE_BASENAMES = /* @__PURE__ */ new Set(["yarn.lock", "pnpm-lock.yaml"]);
function isSupportedLockfile(filePath) {
  return LOCKFILE_BASENAMES.has(path3.basename(filePath));
}
function isUnsupportedLockfile(filePath) {
  return UNSUPPORTED_LOCKFILE_BASENAMES.has(path3.basename(filePath));
}
function addDependenciesFromPackages(packages, dependencies) {
  for (const packagePath of Object.keys(packages)) {
    if (!packagePath) {
      continue;
    }
    const match = /node_modules\/(.+)$/.exec(packagePath);
    const dependencyPath = match?.[1];
    if (!dependencyPath) {
      continue;
    }
    dependencies.add(dependencyPath);
  }
}
function hasPackagesObject(lockfile) {
  return typeof lockfile === "object" && lockfile !== null && "packages" in lockfile && typeof lockfile.packages === "object" && lockfile.packages !== null;
}
function extractDependencies(lockfile) {
  if (!hasPackagesObject(lockfile)) {
    throw new Error("unsupported-lockfile-format: expected lockfile.packages object");
  }
  const dependencies = /* @__PURE__ */ new Set();
  addDependenciesFromPackages(lockfile.packages, dependencies);
  return dependencies;
}
function findChangedLockfiles({ baseSha, headSha, cwd = process.cwd() }) {
  const changedFiles2 = listChangedFiles({ baseSha, headSha, cwd });
  return {
    changedFiles: changedFiles2.filter(isSupportedLockfile),
    unsupportedFiles: changedFiles2.filter(isUnsupportedLockfile)
  };
}
function compareLockfiles({ file, baseContent, headContent }) {
  const newDependencies = [];
  try {
    const baseLockfile = JSON.parse(baseContent);
    const headLockfile = JSON.parse(headContent);
    const baseDependencies = extractDependencies(baseLockfile);
    const headDependencies = extractDependencies(headLockfile);
    for (const dependency of Array.from(headDependencies).sort(compareStrings)) {
      if (!baseDependencies.has(dependency)) {
        newDependencies.push(`${file}: ${dependency}`);
      }
    }
  } catch (error) {
    return { newDependencies: [], errors: [`${file}:parse-failed:${getErrorMessage(error)}`] };
  }
  return { newDependencies, errors: [] };
}
function checkChangedLockfiles({ baseSha, headSha, cwd = process.cwd() }) {
  const { changedFiles: changedFiles2, unsupportedFiles } = findChangedLockfiles({ baseSha, headSha, cwd });
  const skippedFiles = [];
  const errors = unsupportedFiles.map((file) => `${file}:unsupported-lockfile`);
  const comparison = compareChangedFiles({ files: changedFiles2, baseSha, cwd, compare: compareLockfiles });
  const { newDependencies } = comparison;
  errors.push(...comparison.errors);
  let status = "clear";
  if (unsupportedFiles.length > 0) {
    status = "unsupported-lockfile";
  } else if (changedFiles2.length === 0) {
    status = "no-lockfiles";
  } else if (errors.length > 0) {
    status = "error";
  } else if (newDependencies.length > 0) {
    status = "new-dependencies";
  }
  return {
    ok: errors.length === 0 && newDependencies.length === 0,
    status,
    changedFiles: changedFiles2,
    unsupportedFiles,
    skippedFiles,
    newDependencies,
    errors
  };
}

// src/lib/pip-requirements.ts
import { existsSync as existsSync2, readFileSync as readFileSync2 } from "node:fs";
import path4 from "node:path";
var SIMPLE_REQUIREMENT_PATTERN = /^([A-Za-z0-9][A-Za-z0-9._-]*)(\s*\[[A-Za-z0-9._,\-\s]+\])?\s*(===|[=~!<>]=|[<>])\s*([^,;\s\\]+)$/;
function splitEnvironmentMarker(content) {
  const index = content.indexOf(";");
  if (index === -1) {
    return { head: content };
  }
  const marker = content.slice(index + 1);
  if (marker === "") {
    return null;
  }
  return { head: content.slice(0, index).trimEnd(), marker };
}
function normalizePackageName(name) {
  return name.toLowerCase().replace(/[-_.]+/g, "-");
}
function normalizeExtras(extras) {
  if (!extras) {
    return "";
  }
  return extras.slice(extras.indexOf("[") + 1, extras.lastIndexOf("]")).split(",").map((extra) => normalizePackageName(extra.trim())).filter(Boolean).sort(compareStrings).join(",");
}
function normalizeMarker(marker) {
  return marker ? marker.replace(/\s+/g, " ").trim() : "";
}
function normalizePath2(filePath) {
  return filePath.replaceAll("\\", "/");
}
function isNamedPipRequirementsFile(filePath) {
  const basename = path4.basename(normalizePath2(filePath)).toLowerCase();
  if (!/\.(txt|in)$/i.test(basename)) {
    return false;
  }
  return /^requirements.*\.(txt|in)$/i.test(basename) || /^.+-requirements\.(txt|in)$/i.test(basename) || /^constraints.*\.(txt|in)$/i.test(basename) || /^.+-constraints\.(txt|in)$/i.test(basename);
}
function isAmbiguousRequirementsDirectoryFile(filePath) {
  const normalized = normalizePath2(filePath);
  const basename = path4.basename(normalized).toLowerCase();
  return /\.(txt|in)$/i.test(basename) && (normalized.startsWith("requirements/") || normalized.includes("/requirements/")) && !isNamedPipRequirementsFile(filePath);
}
function stripInlineComment(line) {
  for (let index = 0; index < line.length; index += 1) {
    if (line[index] === "#" && (index === 0 || /\s/.test(line[index - 1] ?? ""))) {
      return line.slice(0, index).trimEnd();
    }
  }
  return line;
}
function complexLine(content, lineNumber, reason2) {
  return {
    type: "complex",
    content: content.replace(/\s+/g, " ").trim(),
    lineNumber,
    reason: reason2
  };
}
function parseRequirementLine(line, lineNumber = 1) {
  const content = stripInlineComment(line).trim();
  if (!content) {
    return { type: "ignored" };
  }
  const lower = content.toLowerCase();
  if (content.endsWith("\\")) {
    return complexLine(content, lineNumber, "line-continuation");
  }
  if (lower.startsWith("-e ") || lower.startsWith("--editable ")) {
    return complexLine(content, lineNumber, "editable");
  }
  if (lower.startsWith("-r ") || lower.startsWith("--requirement ") || lower.startsWith("-c ") || lower.startsWith("--constraint ")) {
    return complexLine(content, lineNumber, "include");
  }
  if (content.startsWith("-")) {
    return complexLine(content, lineNumber, "option");
  }
  if (/^(git|hg|svn|bzr)\+/.test(lower) || /^[a-z][a-z0-9+.-]*:\/\//i.test(content)) {
    return complexLine(content, lineNumber, "url");
  }
  if (content.startsWith("./") || content.startsWith("../") || content.startsWith("/") || content.startsWith("~/")) {
    return complexLine(content, lineNumber, "path");
  }
  if (/\s@\s/.test(content)) {
    return complexLine(content, lineNumber, "direct-reference");
  }
  const requirement = splitEnvironmentMarker(content);
  const match = requirement ? SIMPLE_REQUIREMENT_PATTERN.exec(requirement.head) : null;
  if (!match && content.includes(",")) {
    return complexLine(content, lineNumber, "range");
  }
  if (!match && /^[A-Za-z0-9][A-Za-z0-9._-]*(\s*\[[A-Za-z0-9._,\-\s]+\])?\s*(?:;\s*.+)?$/.test(content)) {
    return complexLine(content, lineNumber, "bare-specifier");
  }
  if (!match) {
    return complexLine(content, lineNumber, "unparseable");
  }
  const rawName = match[1];
  const rawExtras = match[2];
  const operator = match[3];
  const version = match[4];
  const rawMarker = requirement?.marker;
  const name = normalizePackageName(rawName);
  const extras = normalizeExtras(rawExtras);
  const marker = normalizeMarker(rawMarker);
  return {
    type: "requirement",
    name,
    operator,
    version,
    extras,
    marker,
    key: `${name}|${extras}|${operator}|${marker}`,
    lineNumber
  };
}
function extractRequirements(content) {
  const dependencies = /* @__PURE__ */ new Set();
  const requirementKeysByName = /* @__PURE__ */ new Map();
  const complexLines = [];
  content.split("\n").forEach((line, index) => {
    const parsed = parseRequirementLine(line, index + 1);
    if (parsed.type === "ignored") {
      return;
    }
    if (parsed.type === "complex") {
      complexLines.push(parsed);
      return;
    }
    dependencies.add(parsed.name);
    const keys = requirementKeysByName.get(parsed.name) ?? /* @__PURE__ */ new Set();
    keys.add(parsed.key);
    requirementKeysByName.set(parsed.name, keys);
  });
  return {
    dependencies,
    requirementKeysByName,
    complexLines
  };
}
function setEquals(left, right) {
  if (left.size !== right.size) {
    return false;
  }
  for (const value of left) {
    if (!right.has(value)) {
      return false;
    }
  }
  return true;
}
function buildComplexLineMap(lines) {
  const complexLineMap = /* @__PURE__ */ new Map();
  for (const line of lines) {
    const key = `${line.reason}|${line.content}`;
    const entry = complexLineMap.get(key) ?? { count: 0, line };
    entry.count += 1;
    complexLineMap.set(key, entry);
  }
  return complexLineMap;
}
function findComplexRequirementLineErrors({ file, baseRequirements, headRequirements }) {
  const errors = [];
  const baseComplexLines = buildComplexLineMap(baseRequirements.complexLines);
  const headComplexLines = buildComplexLineMap(headRequirements.complexLines);
  const keys = /* @__PURE__ */ new Set([...baseComplexLines.keys(), ...headComplexLines.keys()]);
  for (const key of Array.from(keys).sort(compareStrings)) {
    const baseEntry = baseComplexLines.get(key);
    const headEntry = headComplexLines.get(key);
    const baseCount = baseEntry?.count ?? 0;
    const headCount = headEntry?.count ?? 0;
    if (baseCount === headCount) {
      continue;
    }
    const descriptor = headEntry?.line ?? baseEntry?.line;
    if (!descriptor) {
      continue;
    }
    for (let index = 0; index < Math.max(baseCount - headCount, 0); index += 1) {
      errors.push(`${file}:unsupported-requirement-removed:${descriptor.content}`);
    }
    for (let index = 0; index < Math.max(headCount - baseCount, 0); index += 1) {
      errors.push(`${file}:unsupported-requirement-added:${descriptor.content}`);
    }
  }
  return errors;
}
function isRecognizedRequirementsContent(content) {
  return content.split("\n").map((line, index) => parseRequirementLine(line, index + 1)).every((parsed) => parsed.type !== "complex" || parsed.reason !== "unparseable");
}
function loadAvailableChangedFileContents({ baseSha, file, cwd }) {
  const contents = [];
  if (pathExistsInGitRevision({ revision: baseSha, filePath: file, cwd })) {
    try {
      contents.push(runGit(["show", `${baseSha}:${file}`], cwd));
    } catch {
      return null;
    }
  }
  const fullPath = path4.join(cwd, file);
  if (existsSync2(fullPath)) {
    try {
      contents.push(readFileSync2(fullPath, "utf8"));
    } catch {
      return null;
    }
  }
  return contents;
}
function classifyChangedPipFiles({ baseSha, headSha, changedFiles: changedFiles2, cwd = process.cwd() }) {
  const allChangedFiles = changedFiles2 ?? listChangedFiles({ baseSha, headSha, cwd });
  const requirementFiles = [];
  const unexpectedFiles = [];
  for (const file of allChangedFiles) {
    if (!isPipRequirementsFile(file)) {
      unexpectedFiles.push(file);
      continue;
    }
    if (!isAmbiguousRequirementsDirectoryFile(file)) {
      requirementFiles.push(file);
      continue;
    }
    const contents = loadAvailableChangedFileContents({ baseSha, file, cwd });
    if (!contents || contents.every(isRecognizedRequirementsContent)) {
      requirementFiles.push(file);
      continue;
    }
    unexpectedFiles.push(file);
  }
  return {
    requirementFiles,
    unexpectedFiles
  };
}
function findChangedPipRequirementFiles({ baseSha, headSha, changedFiles: changedFiles2, cwd = process.cwd() }) {
  const allChangedFiles = changedFiles2 ?? listChangedFiles({ baseSha, headSha, cwd });
  return {
    changedFiles: allChangedFiles.filter(isPipRequirementsFile)
  };
}
function comparePipRequirements({ file, baseContent, headContent }) {
  const newDependencies = [];
  const baseRequirements = extractRequirements(baseContent);
  const headRequirements = extractRequirements(headContent);
  const errors = findComplexRequirementLineErrors({ file, baseRequirements, headRequirements });
  const dependencyNames = /* @__PURE__ */ new Set([
    ...baseRequirements.dependencies,
    ...headRequirements.dependencies
  ]);
  for (const dependency of Array.from(dependencyNames).sort(compareStrings)) {
    const baseKeys = baseRequirements.requirementKeysByName.get(dependency) ?? /* @__PURE__ */ new Set();
    const headKeys = headRequirements.requirementKeysByName.get(dependency) ?? /* @__PURE__ */ new Set();
    if (baseKeys.size === 0) {
      newDependencies.push(`${file}: ${dependency}`);
      continue;
    }
    if (headKeys.size === 0) {
      errors.push(`${file}:dependency-removed:${dependency}`);
      continue;
    }
    if (!setEquals(baseKeys, headKeys)) {
      errors.push(`${file}:requirement-variants-changed:${dependency}`);
    }
  }
  return { newDependencies, errors };
}
function checkChangedPipRequirements({ baseSha, headSha, changedFiles: changedFiles2, cwd = process.cwd() }) {
  const { changedFiles: requirementFiles } = findChangedPipRequirementFiles({ baseSha, headSha, changedFiles: changedFiles2, cwd });
  const skippedFiles = [];
  const { newDependencies, errors } = compareChangedFiles({ files: requirementFiles, baseSha, cwd, compare: comparePipRequirements });
  let status = "clear";
  if (requirementFiles.length === 0) {
    status = "no-dependency-files";
  } else if (errors.length > 0) {
    status = "error";
  } else if (newDependencies.length > 0) {
    status = "new-dependencies";
  }
  return {
    ok: errors.length === 0 && newDependencies.length === 0,
    status,
    changedFiles: requirementFiles,
    skippedFiles,
    newDependencies,
    errors
  };
}

// src/lib/update-versions.ts
var PATCH = "version-update:semver-patch";
var MINOR = "version-update:semver-minor";
var MAJOR = "version-update:semver-major";
var SEVERITY = [PATCH, MINOR, MAJOR];
var BUMP_LINE = /^Bumps (?<subject>.*) from (?<from>v?\d[^ ]*) to (?<to>v?\d[^ ]*)\.(?: This release includes the previously tagged commit\.)?$/m;
var UPDATES_LINE = /^Updates `(?<name>\S+)` (?:from (?<from>\S+) )?to (?<to>\S+)$/gm;
var VERSION = /^v?(?<major>\d+)(?=$|[.+_-])(?:\.(?<minor>\d+))?/i;
var FULL_SHA = /^[0-9a-f]{40}/i;
function severity(updateType2) {
  return SEVERITY.indexOf(updateType2);
}
function moreSevereUpdateType(left, right) {
  return severity(right) > severity(left) ? right : left;
}
function sameNumber(left, right) {
  const strip = (value) => value?.replace(/^0+(?=\d)/, "");
  return strip(left) === strip(right);
}
function calculateUpdateType(from, to) {
  const before = VERSION.exec(from)?.groups;
  const after = VERSION.exec(to)?.groups;
  if (!before || !after || from === to) {
    return "";
  }
  if (!sameNumber(before.major, after.major)) {
    return MAJOR;
  }
  return sameNumber(before.minor, after.minor) ? PATCH : MINOR;
}
function bumpedDependencyName(subject) {
  const end = subject.startsWith("[") ? subject.indexOf("](") : -1;
  return end === -1 ? subject : subject.slice(1, end);
}
function parseDescribedUpdates(commitMessage) {
  const bump = BUMP_LINE.exec(commitMessage)?.groups;
  const updates = /* @__PURE__ */ new Map();
  for (const match of commitMessage.matchAll(UPDATES_LINE)) {
    const { name, from, to } = match.groups;
    const described = updates.get(name) ?? [];
    described.push({ prevVersion: from ?? "", newVersion: to });
    updates.set(name, described);
  }
  return {
    bump: bump ? { dependencyName: bumpedDependencyName(bump.subject), prevVersion: bump.from, newVersion: bump.to } : null,
    updates
  };
}
function asString2(value) {
  return typeof value === "string" ? value : "";
}
function isComparable(describedVersion, metadataVersion) {
  return describedVersion !== "" && metadataVersion !== "" && !describedVersion.includes("`") && !FULL_SHA.test(metadataVersion);
}
function pairWithDescription(dependencies, described) {
  if (described.updates.size === 0) {
    return dependencies.length === 1 && described.bump?.dependencyName === dependencies[0].dependencyName ? [described.bump] : [];
  }
  const seen = /* @__PURE__ */ new Map();
  return dependencies.map(({ dependencyName }) => {
    const position = seen.get(dependencyName) ?? 0;
    seen.set(dependencyName, position + 1);
    return described.updates.get(dependencyName)?.[position];
  });
}
function findUnlistedDependencies(dependencies, described) {
  const listed2 = /* @__PURE__ */ new Map();
  for (const { dependencyName } of dependencies) {
    listed2.set(dependencyName, (listed2.get(dependencyName) ?? 0) + 1);
  }
  if (described.updates.size === 0) {
    return described.bump && !listed2.has(described.bump.dependencyName) ? [described.bump.dependencyName] : [];
  }
  return [...described.updates].filter(([name, updates]) => updates.length > (listed2.get(name) ?? 0)).map(([name]) => name);
}
function reconcileUpdates({ updatedDependenciesJson: updatedDependenciesJson2, updateType: updateType2, commitMessage }) {
  const dependencies = parseUpdatedDependencies(updatedDependenciesJson2);
  if (!dependencies || commitMessage === null) {
    return { dependencies, updateType: updateType2, corrections: [], unlistedDependencies: [] };
  }
  const described = parseDescribedUpdates(commitMessage);
  const pairs = pairWithDescription(dependencies, described);
  const corrections = /* @__PURE__ */ new Map();
  for (const [index, dependency] of dependencies.entries()) {
    const description = pairs[index];
    const metadataVersion = asString2(dependency.newVersion);
    if (!description || !isComparable(description.newVersion, metadataVersion) || description.newVersion === metadataVersion) {
      continue;
    }
    const prevVersion = description.prevVersion || asString2(dependency.prevVersion);
    const metadataUpdateType2 = asString2(dependency.updateType);
    const describedUpdateType = calculateUpdateType(prevVersion, description.newVersion);
    corrections.set(index, {
      dependencyName: dependency.dependencyName,
      prevVersion,
      newVersion: description.newVersion,
      metadataVersion,
      metadataUpdateType: metadataUpdateType2,
      // The stale type still counts where it is the larger one: it can raise
      // the result, never lower it.
      updateType: describedUpdateType === "" ? "" : moreSevereUpdateType(describedUpdateType, metadataUpdateType2)
    });
  }
  const unlistedDependencies = findUnlistedDependencies(dependencies, described);
  if (corrections.size === 0) {
    return { dependencies, updateType: updateType2, corrections: [], unlistedDependencies };
  }
  const correctionList = [...corrections.values()];
  const corrected = dependencies.map((dependency, index) => {
    const correction = corrections.get(index);
    return correction ? { ...dependency, prevVersion: correction.prevVersion, newVersion: correction.newVersion, updateType: correction.updateType } : dependency;
  });
  const effectiveUpdateType = correctionList.some((correction) => correction.updateType === "") ? "" : corrected.reduce((highest, dependency) => moreSevereUpdateType(highest, asString2(dependency.updateType)), updateType2);
  return { dependencies: corrected, updateType: effectiveUpdateType, corrections: correctionList, unlistedDependencies };
}
function largestImageTagUpdate(changes) {
  let largest = null;
  for (const { from, to } of changes) {
    if (from.tag === null || to.tag === null) {
      continue;
    }
    const updateType2 = calculateUpdateType(from.tag, to.tag);
    if (updateType2 !== "" && (largest === null || severity(updateType2) > severity(largest.updateType))) {
      largest = { image: normalizeImageName(to.name), fromTag: from.tag, toTag: to.tag, updateType: updateType2 };
    }
  }
  return largest;
}
function code(value) {
  return `\`${value.replaceAll("`", "") || " "}\``;
}
var MAX_NOTES = 10;
function limitNotes(notes) {
  return notes.length > MAX_NOTES ? [...notes.slice(0, MAX_NOTES), `- Stale Dependabot metadata: ${notes.length - MAX_NOTES} more dependencies`] : notes;
}
function describeCorrections(corrections) {
  return limitNotes(corrections.map(({ dependencyName, prevVersion, newVersion, metadataVersion, metadataUpdateType: metadataUpdateType2 }) => {
    const claimed = metadataUpdateType2 ? ` as ${code(metadataUpdateType2)}` : "";
    return `- Stale Dependabot metadata: ${code(dependencyName)} goes from ${code(prevVersion)} to ${code(newVersion)}; the metadata still reports ${code(metadataVersion)}${claimed}`;
  }));
}
function describeUnlistedDependencies(names) {
  return names.length > 0 ? [`- Inconsistent Dependabot metadata: the commit message describes updates its metadata does not list: ${names.slice(0, MAX_NOTES).map(code).join(", ")}`] : [];
}
function describeImageTagUpdate({ image, fromTag, toTag, updateType: updateType2 }) {
  return `- Image tags: ${code(image)} goes from ${code(fromTag)} to ${code(toTag)}, a ${code(updateType2)} change`;
}

// src/lib/uv-lockfiles.ts
var import_toml = __toESM(require_toml(), 1);
import path5 from "node:path";
var UV_LOCKFILE_BASENAME = "uv.lock";
function isUvLockfile(filePath) {
  return path5.basename(filePath) === UV_LOCKFILE_BASENAME;
}
function addDependenciesFromPackages2(packages, dependencies) {
  for (const pkg of packages) {
    if (!pkg || typeof pkg !== "object" || typeof pkg.name !== "string" || pkg.name.trim() === "") {
      throw new Error("unsupported-lockfile-format: expected each package entry to have a name");
    }
    dependencies.add(pkg.name);
  }
}
function parseUvLock(content) {
  return import_toml.default.parse(content);
}
function extractDependencies2(lockfile) {
  if (!Array.isArray(lockfile.package)) {
    throw new TypeError("unsupported-lockfile-format: expected lockfile.package array");
  }
  const dependencies = /* @__PURE__ */ new Set();
  addDependenciesFromPackages2(lockfile.package, dependencies);
  return dependencies;
}
function findChangedUvLockfiles({ baseSha, headSha, changedFiles: changedFiles2, cwd = process.cwd() }) {
  const allChangedFiles = changedFiles2 ?? listChangedFiles({ baseSha, headSha, cwd });
  return {
    changedFiles: allChangedFiles.filter(isUvLockfile)
  };
}
function compareUvLockfiles({ file, baseContent, headContent }) {
  const newDependencies = [];
  try {
    const baseLockfile = parseUvLock(baseContent);
    const headLockfile = parseUvLock(headContent);
    const baseDependencies = extractDependencies2(baseLockfile);
    const headDependencies = extractDependencies2(headLockfile);
    for (const dependency of Array.from(headDependencies).sort(compareStrings)) {
      if (!baseDependencies.has(dependency)) {
        newDependencies.push(`${file}: ${dependency}`);
      }
    }
  } catch (error) {
    return { newDependencies: [], errors: [`${file}:parse-failed:${getErrorMessage(error)}`] };
  }
  return { newDependencies, errors: [] };
}
function checkChangedUvLockfiles({ baseSha, headSha, cwd = process.cwd() }) {
  const { changedFiles: changedFiles2 } = findChangedUvLockfiles({ baseSha, headSha, cwd });
  const skippedFiles = [];
  const { newDependencies, errors } = compareChangedFiles({ files: changedFiles2, baseSha, cwd, compare: compareUvLockfiles });
  let status = "clear";
  if (changedFiles2.length === 0) {
    status = "no-lockfiles";
  } else if (errors.length > 0) {
    status = "error";
  } else if (newDependencies.length > 0) {
    status = "new-dependencies";
  }
  return {
    ok: errors.length === 0 && newDependencies.length === 0,
    status,
    changedFiles: changedFiles2,
    skippedFiles,
    newDependencies,
    errors
  };
}

// src/entrypoints/evaluate-pull-request.ts
function requiredEnv(name) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing ${name}`);
  }
  return value;
}
var githubOutputPath = requiredEnv("GITHUB_OUTPUT");
function setOutput(name, value) {
  const delimiter = `EOF_${randomUUID()}`;
  appendFileSync(githubOutputPath, `${name}<<${delimiter}
${String(value)}
${delimiter}
`);
}
function writeOutputs(outputs2) {
  for (const [name, value] of Object.entries(outputs2)) {
    setOutput(name, value);
  }
}
function isAutoMergeableUpdateType(updateType2) {
  return updateType2 === "version-update:semver-patch" || updateType2 === "version-update:semver-minor";
}
function hasApprovalPayload(entry) {
  return entry.payload !== null;
}
var event = JSON.parse(readFileSync3(requiredEnv("GITHUB_EVENT_PATH"), "utf8"));
var pullRequest = event.pull_request;
var outputs = {
  "candidate": "false",
  "quarantine-passed": "false",
  "automerge-enabled": "false",
  "reason": "not-pull-request",
  "package-ecosystem": "",
  "update-type": "",
  "age-days": "0",
  "cooldown-days": "0",
  "dependency-file-status": "skipped",
  "lockfile-status": "skipped"
};
function setDependencyFileStatus(status) {
  outputs["dependency-file-status"] = status;
  outputs["lockfile-status"] = status;
}
if (!pullRequest) {
  writeOutputs(outputs);
  process.exit(0);
}
if (pullRequest.user?.login !== "dependabot[bot]") {
  outputs.reason = "not-dependabot";
  writeOutputs(outputs);
  process.exit(0);
}
var token = process.env.GITHUB_TOKEN;
var quarantineDays = parseQuarantineDays(process.env.QUARANTINE_DAYS);
var fallbackCooldownDays = parseFallbackCooldownDays(process.env.FALLBACK_COOLDOWN_DAYS);
var digestOnlyMode = parseDigestOnlyMode(process.env.DIGEST_ONLY_UPDATES);
var digestOnlyExtraDays = parseDigestOnlyExtraDays(process.env.DIGEST_ONLY_EXTRA_DAYS);
var allowedEcosystems = new Set(parseCsvList(process.env.ALLOWED_ECOSYSTEMS));
var packageEcosystem = process.env.METADATA_PACKAGE_ECOSYSTEM ?? "";
var metadataUpdateType = process.env.METADATA_UPDATE_TYPE ?? "";
var updatedDependenciesJson = process.env.METADATA_UPDATED_DEPENDENCIES_JSON;
var github = new GitHubClient({ token });
var reconciled = reconcileUpdates({
  updatedDependenciesJson,
  updateType: metadataUpdateType,
  commitMessage: updatedDependenciesJson ? await github.getFirstCommitMessage(pullRequest.number) : null
});
var updateType = reconciled.updateType;
var dependencyKey = buildDependencyKey(reconciled.dependencies);
var versionsCorrected = reconciled.corrections.length > 0;
var approvalNotes = [
  ...describeCorrections(reconciled.corrections),
  ...describeUnlistedDependencies(reconciled.unlistedDependencies)
];
outputs["package-ecosystem"] = packageEcosystem;
outputs["update-type"] = updateType;
console.log(`Evaluating PR #${pullRequest.number}`);
console.log(`  Ecosystem: ${packageEcosystem || "unknown"}`);
console.log(`  Update type: ${updateType || "unknown"}`);
for (const correction of reconciled.corrections) {
  console.log(`  Stale metadata: ${correction.dependencyName} goes from ${correction.prevVersion || "unknown"} to ${correction.newVersion}; the metadata still reports ${correction.metadataVersion} (${correction.metadataUpdateType || "no update type"}).`);
}
var candidate = true;
var reason = "eligible";
var pipFileClassification = null;
var changedFiles = [];
var verifiedRebuild = false;
var approvalDetails = [];
if (!allowedEcosystems.has(packageEcosystem)) {
  candidate = false;
  reason = `unsupported-ecosystem:${packageEcosystem || "unknown"}`;
  console.log(`  Skipping: ${reason}`);
}
if (candidate && reconciled.unlistedDependencies.length > 0) {
  candidate = false;
  reason = "inconsistent-update-metadata";
  console.log("  The commit message describes updates its metadata does not list:");
  for (const name of reconciled.unlistedDependencies) {
    console.log(`    - ${name}`);
  }
}
if (candidate && !isAutoMergeableUpdateType(updateType)) {
  candidate = false;
  reason = `unsupported-update-type:${updateType || "unknown"}`;
  console.log(`  Skipping: ${reason}`);
}
if (candidate) {
  changedFiles = listChangedFiles({
    baseSha: pullRequest.base.sha,
    headSha: pullRequest.head.sha
  });
  pipFileClassification = packageEcosystem === "pip" ? classifyChangedPipFiles({
    baseSha: pullRequest.base.sha,
    headSha: pullRequest.head.sha,
    changedFiles
  }) : null;
  const unexpectedFiles = pipFileClassification ? pipFileClassification.unexpectedFiles : findUnexpectedFiles({
    packageEcosystem,
    changedFiles
  });
  if (unexpectedFiles.length > 0) {
    candidate = false;
    reason = "unexpected-file-modifications";
    console.log("  Unexpected files changed:");
    for (const file of unexpectedFiles) {
      console.log(`    - ${file}`);
    }
  }
}
if (candidate && packageEcosystem === "github_actions") {
  const trustedActionOwners = new Set(parseCsvList(process.env.TRUSTED_ACTION_OWNERS));
  const dependencyNames = process.env.METADATA_DEPENDENCY_NAMES ?? "";
  if (!trustedActionOwners.has("*")) {
    const owners = extractActionOwners(dependencyNames);
    if (owners.size === 0) {
      candidate = false;
      reason = "missing-action-dependency-names";
      console.log("  Trusted action owners check failed: no dependency names available.");
    } else {
      const untrustedOwners = [...owners].filter((owner) => !trustedActionOwners.has(owner));
      if (untrustedOwners.length > 0) {
        candidate = false;
        reason = "untrusted-action-owner";
        console.log("  Untrusted action owners:");
        for (const owner of untrustedOwners) {
          console.log(`    - ${owner}`);
        }
      } else {
        console.log(`  All action owners trusted: ${[...owners].join(", ")}`);
      }
    }
  } else {
    console.log("  Trusted action owners check skipped (wildcard).");
  }
}
if (candidate && (packageEcosystem === "docker" || packageEcosystem === "docker_compose")) {
  console.log("  Checking changed image references...");
  const trustedImages = parseCsvList(process.env.TRUSTED_IMAGES);
  const imageResult = checkChangedImageReferences({
    baseSha: pullRequest.base.sha,
    changedFiles,
    trustedImages
  });
  let imageStatus = imageResult.status;
  dependencyKey = buildDependencyKey(reconciled.dependencies, imageDigestKeys(imageResult.changes));
  for (const change of imageResult.changes) {
    console.log(`  ${change.file}:${change.line}: ${formatImageReference(change.from)} -> ${formatImageReference(change.to)}`);
  }
  const tagUpdate = largestImageTagUpdate(imageResult.changes);
  if (tagUpdate && moreSevereUpdateType(updateType, tagUpdate.updateType) !== updateType) {
    console.log(`  Image tags: ${tagUpdate.image} goes from ${tagUpdate.fromTag} to ${tagUpdate.toTag}, a ${tagUpdate.updateType} change; the commit message says ${updateType}.`);
    updateType = tagUpdate.updateType;
    approvalNotes.push(describeImageTagUpdate(tagUpdate));
  }
  if (imageStatus === "digest-only-update" && digestOnlyMode !== "manual") {
    console.log("  Comparing digest-only updates with the content they replace...");
    const outcome = await evaluateDigestOnlyUpdates({
      imageResult,
      mode: digestOnlyMode,
      trustedImages,
      registry: new RegistryReader()
    });
    imageStatus = outcome.status;
    verifiedRebuild = outcome.verifiedRebuild;
    approvalDetails = outcome.details;
    for (const line of summarizeEvidence(outcome.evidence)) {
      console.log(`    ${line}`);
    }
  }
  setDependencyFileStatus(imageStatus);
  if (imageStatus === "error") {
    candidate = false;
    reason = "dependency-file-check-failed";
    console.log("  Image reference check failed:");
    for (const error of imageResult.errors) {
      console.log(`    - ${error}`);
    }
  } else if (imageStatus === "invalid-trusted-images") {
    candidate = false;
    reason = "invalid-trusted-images";
    console.log("  Invalid trusted-images entries:");
    for (const entry of imageResult.invalidTrustedImages) {
      console.log(`    - ${entry}`);
    }
  } else if (imageStatus === "unexpected-image-change") {
    candidate = false;
    reason = "unexpected-image-change";
    console.log("  Changes other than an image tag or digest:");
    for (const violation of imageResult.violations) {
      console.log(`    - ${violation}`);
    }
  } else if (imageStatus === "unpinned-image") {
    candidate = false;
    reason = "unpinned-image";
    console.log("  Image references not pinned to a digest:");
    for (const image of imageResult.unpinnedImages) {
      console.log(`    - ${image}`);
    }
  } else if (imageStatus === "digest-only-update") {
    candidate = false;
    reason = "digest-only-update";
    console.log("  Image tags re-pushed with new content (digest changed, tag unchanged):");
    for (const image of imageResult.digestOnlyUpdates) {
      console.log(`    - ${image}`);
    }
  } else if (imageStatus === "no-image-changes") {
    candidate = false;
    reason = "no-image-changes";
    console.log("  No image references changed; manual review required.");
  } else if (imageStatus === "untrusted-image") {
    candidate = false;
    reason = "untrusted-image";
    console.log("  Images not listed in trusted-images:");
    for (const image of imageResult.untrustedImages) {
      console.log(`    - ${image}`);
    }
  } else if (!isAutoMergeableUpdateType(updateType)) {
    candidate = false;
    reason = `unsupported-update-type:${updateType}`;
    console.log(`  Skipping: ${reason}`);
  } else if (verifiedRebuild) {
    console.log("  Digest-only updates verified as rebuilds; all changed image references are pinned and trusted.");
  } else {
    console.log("  All changed image references are pinned and trusted.");
  }
}
if (candidate && packageEcosystem === "npm_and_yarn") {
  console.log("  Checking changed npm lockfiles for newly introduced dependencies...");
  const lockfileResult = checkChangedLockfiles({
    baseSha: pullRequest.base.sha,
    headSha: pullRequest.head.sha
  });
  setDependencyFileStatus(lockfileResult.status);
  if (lockfileResult.changedFiles.length > 0) {
    console.log(`  Changed lockfiles: ${lockfileResult.changedFiles.join(", ")}`);
  } else {
    console.log("  No changed npm lockfiles found.");
  }
  for (const unsupportedFile of lockfileResult.unsupportedFiles) {
    console.log(`  Unsupported lockfile changed: ${unsupportedFile}`);
  }
  for (const skippedFile of lockfileResult.skippedFiles) {
    console.log(`  Note: ${skippedFile}`);
  }
  if (lockfileResult.status === "unsupported-lockfile") {
    candidate = false;
    reason = "unsupported-lockfile";
    console.log("  Unsupported lockfiles require manual review.");
  } else if (lockfileResult.status === "no-lockfiles") {
    candidate = false;
    reason = "no-lockfiles";
    console.log("  No supported npm lockfiles changed; manual review required.");
  } else if (lockfileResult.errors.length > 0) {
    candidate = false;
    reason = "lockfile-check-failed";
    console.log("  Lockfile check failed:");
    for (const error of lockfileResult.errors) {
      console.log(`    - ${error}`);
    }
  } else if (lockfileResult.newDependencies.length > 0) {
    candidate = false;
    reason = "new-dependencies";
    console.log("  New dependencies detected:");
    for (const dependency of lockfileResult.newDependencies) {
      console.log(`    - ${dependency}`);
    }
  } else {
    console.log("  No newly introduced dependencies detected.");
  }
}
if (candidate && packageEcosystem === "uv") {
  console.log("  Checking changed uv lockfiles for newly introduced dependencies...");
  const lockfileResult = checkChangedUvLockfiles({
    baseSha: pullRequest.base.sha,
    headSha: pullRequest.head.sha
  });
  setDependencyFileStatus(lockfileResult.status);
  if (lockfileResult.changedFiles.length > 0) {
    console.log(`  Changed uv lockfiles: ${lockfileResult.changedFiles.join(", ")}`);
  } else {
    console.log("  No changed uv lockfiles found.");
  }
  for (const skippedFile of lockfileResult.skippedFiles) {
    console.log(`  Note: ${skippedFile}`);
  }
  if (lockfileResult.status === "no-lockfiles") {
    candidate = false;
    reason = "no-lockfiles";
    console.log("  No changed uv lockfiles found; manual review required.");
  } else if (lockfileResult.errors.length > 0) {
    candidate = false;
    reason = "dependency-file-check-failed";
    console.log("  uv lockfile check failed:");
    for (const error of lockfileResult.errors) {
      console.log(`    - ${error}`);
    }
  } else if (lockfileResult.newDependencies.length > 0) {
    candidate = false;
    reason = "new-dependencies";
    console.log("  New dependencies detected:");
    for (const dependency of lockfileResult.newDependencies) {
      console.log(`    - ${dependency}`);
    }
  } else {
    console.log("  No newly introduced dependencies detected.");
  }
}
if (candidate && packageEcosystem === "pip") {
  console.log("  Checking changed pip requirements files for newly introduced dependencies...");
  const requirementsResult = checkChangedPipRequirements({
    baseSha: pullRequest.base.sha,
    headSha: pullRequest.head.sha,
    changedFiles: pipFileClassification?.requirementFiles
  });
  setDependencyFileStatus(requirementsResult.status);
  if (requirementsResult.changedFiles.length > 0) {
    console.log(`  Changed pip requirements files: ${requirementsResult.changedFiles.join(", ")}`);
  } else {
    console.log("  No changed pip requirements files found.");
  }
  for (const skippedFile of requirementsResult.skippedFiles) {
    console.log(`  Note: ${skippedFile}`);
  }
  if (requirementsResult.errors.length > 0) {
    candidate = false;
    reason = "dependency-file-check-failed";
    console.log("  Pip requirements check failed:");
    for (const error of requirementsResult.errors) {
      console.log(`    - ${error}`);
    }
  } else if (requirementsResult.newDependencies.length > 0) {
    candidate = false;
    reason = "new-dependencies";
    console.log("  New dependencies detected:");
    for (const dependency of requirementsResult.newDependencies) {
      console.log(`    - ${dependency}`);
    }
  } else {
    console.log("  No newly introduced dependencies detected.");
  }
}
outputs.candidate = candidate ? "true" : "false";
outputs["update-type"] = updateType;
var existingComments = await github.listIssueComments(pullRequest.number);
var existingApprovalComment = existingComments.filter((comment) => comment.user?.login === "github-actions[bot]").map((comment) => ({ comment, payload: parseApprovalComment(comment.body) })).filter(hasApprovalPayload).sort((left, right) => Date.parse(right.comment.updated_at) - Date.parse(left.comment.updated_at))[0];
var checkedAt = resolveApprovalCheckedAt({
  existingPayload: existingApprovalComment?.payload,
  existingComment: existingApprovalComment?.comment,
  sha: pullRequest.head.sha,
  dependencyKey,
  verifiedRebuild,
  versionsCorrected
});
var cooldownNoticed = hasUnappliedCooldownNotice(pullRequest.body);
var rebuildDays = verifiedRebuild ? digestOnlyExtraDays : 0;
var cooldownDays = resolveApprovalCooldownDays({
  existingPayload: existingApprovalComment?.payload,
  sha: pullRequest.head.sha,
  dependencyKey,
  verifiedRebuild,
  versionsCorrected,
  detectedCooldownDays: (cooldownNoticed ? fallbackCooldownDays : 0) + rebuildDays
});
var requiredAgeDays = requiredApprovalAgeDays({ quarantineDays, cooldownDays });
var ageDays = calculateAgeDays(checkedAt);
var quarantinePassed = ageDays >= requiredAgeDays;
var approvalStatus = candidate ? "approved" : "rejected";
outputs["age-days"] = String(ageDays);
outputs["cooldown-days"] = String(cooldownDays);
outputs["quarantine-passed"] = quarantinePassed ? "true" : "false";
outputs["automerge-enabled"] = pullRequest.auto_merge ? "true" : "false";
if (cooldownNoticed) {
  console.log("  Dependabot could not apply its cooldown: the registry gave no publication date.");
}
if (rebuildDays > 0) {
  console.log(`  Digest-only update: ${rebuildDays} day(s) added before the quarantine.`);
}
if (cooldownDays > 0) {
  console.log(`  Waiting ${cooldownDays} day(s) before the ${quarantineDays}-day quarantine.`);
}
console.log(`  Approval age: ${ageDays} day(s)`);
var approvalCommentBody = buildApprovalComment({
  status: approvalStatus,
  sha: pullRequest.head.sha,
  reason,
  packageEcosystem,
  updateType,
  dependencyFileStatus: outputs["dependency-file-status"],
  lockfileStatus: outputs["lockfile-status"],
  dependencyKey,
  checkedAt,
  cooldownDays,
  rebuildDays,
  notes: approvalNotes,
  details: approvalDetails
});
if (existingApprovalComment) {
  await github.updateIssueComment(existingApprovalComment.comment.id, approvalCommentBody);
} else {
  await github.createIssueComment(pullRequest.number, approvalCommentBody);
}
if (!candidate) {
  outputs.reason = reason;
  writeOutputs(outputs);
  process.exit(0);
}
if (!quarantinePassed) {
  outputs.reason = "waiting-for-quarantine";
  console.log(`  Approval signal written. Waiting until the approval is ${requiredAgeDays} day(s) old.`);
  writeOutputs(outputs);
  process.exit(0);
}
if (pullRequest.auto_merge) {
  outputs.reason = "auto-merge-already-enabled";
  console.log("  Auto-merge is already enabled.");
  writeOutputs(outputs);
  process.exit(0);
}
outputs.reason = "approved-awaiting-cron";
console.log("  Approval signal written. Cron may enable auto-merge after quarantine.");
writeOutputs(outputs);
