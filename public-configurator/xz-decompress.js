// ErgoKeeb Configurator — Pure-JS XZ (LZMA2) & LZMA1 Decompressor
// Decodes Vial's embedded LZMA/XZ-compressed keyboard_definition (vial.json)
// directly in the browser with zero external dependencies.

(function (global) {
  const NUM_STATES = 12;
  const NUM_POS_STATES_MAX = 16;
  const NUM_LEN_TO_POS_STATES = 4;
  const MATCH_MIN_LEN = 2;
  const END_POS_MODEL_INDEX = 14;
  const NUM_FULL_DISTANCES = 1 << (END_POS_MODEL_INDEX >> 1);
  const ALIGN_BITS = 4;

  class RangeDecoder {
    constructor(src, pos, end) {
      this.src = src;
      this.pos = pos;
      this.end = end;
      this.range = 0xFFFFFFFF;
      this.code = 0;
      // Skip leading 0x00 byte and read 4 initial bytes
      this.pos++;
      for (let i = 0; i < 4; i++) {
        this.code = ((this.code << 8) | (this.pos < this.end ? this.src[this.pos++] : 0)) >>> 0;
      }
    }

    normalize() {
      if (this.range < 0x01000000) {
        this.range = (this.range << 8) >>> 0;
        this.code = ((this.code << 8) | (this.pos < this.end ? this.src[this.pos++] : 0)) >>> 0;
      }
    }

    decodeBit(probs, idx) {
      this.normalize();
      const prob = probs[idx];
      const bound = (this.range >>> 11) * prob;
      if (this.code < bound) {
        this.range = bound >>> 0;
        probs[idx] = prob + ((2048 - prob) >>> 5);
        return 0;
      } else {
        this.range = (this.range - bound) >>> 0;
        this.code = (this.code - bound) >>> 0;
        probs[idx] = prob - (prob >>> 5);
        return 1;
      }
    }

    decodeBitTree(probs, offset, numBits) {
      let m = 1;
      for (let i = 0; i < numBits; i++) {
        m = (m << 1) | this.decodeBit(probs, offset + m);
      }
      return m - (1 << numBits);
    }

    decodeReverseBitTree(probs, offset, numBits) {
      let m = 1;
      let sym = 0;
      for (let i = 0; i < numBits; i++) {
        const bit = this.decodeBit(probs, offset + m);
        m = (m << 1) | bit;
        sym |= bit << i;
      }
      return sym;
    }

    decodeDirectBits(numBits) {
      let res = 0;
      for (let i = 0; i < numBits; i++) {
        this.normalize();
        this.range >>>= 1;
        this.code = (this.code - this.range) >>> 0;
        if ((this.code & 0x80000000) !== 0) {
          this.code = (this.code + this.range) >>> 0;
          res = (res << 1);
        } else {
          res = (res << 1) | 1;
        }
      }
      return res >>> 0;
    }
  }

  class LenDecoder {
    constructor() {
      this.choice = new Uint16Array(2);
      this.low = new Uint16Array(NUM_POS_STATES_MAX * 8);
      this.mid = new Uint16Array(NUM_POS_STATES_MAX * 8);
      this.high = new Uint16Array(256);
      this.reset();
    }

    reset() {
      this.choice.fill(1024);
      this.low.fill(1024);
      this.mid.fill(1024);
      this.high.fill(1024);
    }

    decode(rc, posState) {
      if (rc.decodeBit(this.choice, 0) === 0) {
        return rc.decodeBitTree(this.low, posState * 8, 3);
      }
      if (rc.decodeBit(this.choice, 1) === 0) {
        return 8 + rc.decodeBitTree(this.mid, posState * 8, 3);
      }
      return 16 + rc.decodeBitTree(this.high, 0, 8);
    }
  }

  class LzmaDecoder {
    constructor() {
      this.lc = 3;
      this.lp = 0;
      this.pb = 2;
      this.isMatch = new Uint16Array(NUM_STATES << 4);
      this.isRep = new Uint16Array(NUM_STATES);
      this.isRepG0 = new Uint16Array(NUM_STATES);
      this.isRepG1 = new Uint16Array(NUM_STATES);
      this.isRepG2 = new Uint16Array(NUM_STATES);
      this.isRep0Long = new Uint16Array(NUM_STATES << 4);
      this.posSlot = new Uint16Array(NUM_LEN_TO_POS_STATES * 64);
      this.posSpecial = new Uint16Array(NUM_FULL_DISTANCES - END_POS_MODEL_INDEX + 16);
      this.posAlign = new Uint16Array(1 << ALIGN_BITS);
      this.lenDec = new LenDecoder();
      this.repLenDec = new LenDecoder();
      this.litProbs = new Uint16Array(0x300 << (this.lc + this.lp));
      this.resetState();
    }

    setProps(propsByte) {
      if (propsByte > 224) throw new Error(`Invalid LZMA properties byte: ${propsByte}`);
      const lc = propsByte % 9;
      const rem = Math.floor(propsByte / 9);
      const lp = rem % 5;
      const pb = Math.floor(rem / 5);
      if (lc + lp > 4) throw new Error(`Unsupported LZMA lc+lp=${lc + lp}`);
      this.lc = lc;
      this.lp = lp;
      this.pb = pb;
      this.litProbs = new Uint16Array(0x300 << (lc + lp));
      this.resetState();
    }

    resetState() {
      this.state = 0;
      this.rep0 = 0;
      this.rep1 = 0;
      this.rep2 = 0;
      this.rep3 = 0;
      this.isMatch.fill(1024);
      this.isRep.fill(1024);
      this.isRepG0.fill(1024);
      this.isRepG1.fill(1024);
      this.isRepG2.fill(1024);
      this.isRep0Long.fill(1024);
      this.posSlot.fill(1024);
      this.posSpecial.fill(1024);
      this.posAlign.fill(1024);
      this.litProbs.fill(1024);
      this.lenDec.reset();
      this.repLenDec.reset();
    }

    decodeChunk(src, srcStart, srcEnd, outBuf, unpackSize) {
      const rc = new RangeDecoder(src, srcStart, srcEnd);
      const posMask = (1 << this.pb) - 1;
      const lpMask = (1 << this.lp) - 1;
      const lc = this.lc;
      const targetLen = outBuf.length + unpackSize;

      while (outBuf.length < targetLen) {
        const pos = outBuf.length;
        const posState = pos & posMask;
        const stIdx = (this.state << 4) + posState;

        if (rc.decodeBit(this.isMatch, stIdx) === 0) {
          // Literal byte
          const prevByte = pos > 0 ? outBuf[pos - 1] : 0;
          const litIdx = ((pos & lpMask) << lc) + (prevByte >>> (8 - lc));
          const probsOffset = litIdx * 0x300;
          let sym = 1;
          if (this.state >= 7) {
            let matchByte = pos >= this.rep0 + 1 ? outBuf[pos - this.rep0 - 1] : 0;
            do {
              const matchBit = (matchByte >>> 7) & 1;
              matchByte = (matchByte << 1) & 0xFF;
              const bit = rc.decodeBit(this.litProbs, probsOffset + ((1 + matchBit) << 8) + sym);
              sym = (sym << 1) | bit;
              if (matchBit !== bit) break;
            } while (sym < 0x100);
          }
          while (sym < 0x100) {
            sym = (sym << 1) | rc.decodeBit(this.litProbs, probsOffset + sym);
          }
          outBuf.push(sym & 0xFF);
          this.state = this.state < 4 ? 0 : this.state < 10 ? this.state - 3 : this.state - 6;
        } else {
          let len;
          if (rc.decodeBit(this.isRep, this.state) === 1) {
            if (rc.decodeBit(this.isRepG0, this.state) === 0) {
              if (rc.decodeBit(this.isRep0Long, stIdx) === 0) {
                // ShortRep
                this.state = this.state < 7 ? 9 : 11;
                const b = pos >= this.rep0 + 1 ? outBuf[pos - this.rep0 - 1] : 0;
                outBuf.push(b);
                continue;
              }
            } else {
              let dist;
              if (rc.decodeBit(this.isRepG1, this.state) === 0) {
                dist = this.rep1;
              } else {
                if (rc.decodeBit(this.isRepG2, this.state) === 0) {
                  dist = this.rep2;
                } else {
                  dist = this.rep3;
                  this.rep3 = this.rep2;
                }
                this.rep2 = this.rep1;
              }
              this.rep1 = this.rep0;
              this.rep0 = dist;
            }
            len = this.repLenDec.decode(rc, posState) + MATCH_MIN_LEN;
            this.state = this.state < 7 ? 8 : 11;
          } else {
            this.rep3 = this.rep2;
            this.rep2 = this.rep1;
            this.rep1 = this.rep0;
            len = this.lenDec.decode(rc, posState) + MATCH_MIN_LEN;
            this.state = this.state < 7 ? 7 : 10;

            const lenToPos = Math.min(len - MATCH_MIN_LEN, NUM_LEN_TO_POS_STATES - 1);
            const slot = rc.decodeBitTree(this.posSlot, lenToPos * 64, 6);
            if (slot >= 4) {
              const numDirectBits = (slot >> 1) - 1;
              let dist = (2 | (slot & 1)) << numDirectBits;
              if (slot < END_POS_MODEL_INDEX) {
                dist += rc.decodeReverseBitTree(this.posSpecial, dist - slot, numDirectBits);
              } else {
                dist += rc.decodeDirectBits(numDirectBits - ALIGN_BITS) << ALIGN_BITS;
                dist += rc.decodeReverseBitTree(this.posAlign, 0, ALIGN_BITS);
              }
              this.rep0 = dist >>> 0;
            } else {
              this.rep0 = slot;
            }
            if (this.rep0 === 0xFFFFFFFF) break;
          }

          for (let i = 0; i < len && outBuf.length < targetLen; i++) {
            const idx = outBuf.length - this.rep0 - 1;
            outBuf.push(idx >= 0 ? outBuf[idx] : 0);
          }
        }
      }
    }
  }

  function readVarint(bytes, posObj) {
    let val = 0;
    let shift = 0;
    for (let i = 0; i < 9; i++) {
      const b = bytes[posObj.pos++];
      val += (b & 0x7F) * Math.pow(2, shift);
      if ((b & 0x80) === 0) return val;
      shift += 7;
    }
    throw new Error('Invalid XZ varint');
  }

  function checkSizeForType(checkType) {
    if (checkType === 0x00) return 0;
    if (checkType >= 0x01 && checkType <= 0x03) return 4;
    if (checkType >= 0x04 && checkType <= 0x06) return 8;
    if (checkType >= 0x07 && checkType <= 0x09) return 16;
    if (checkType >= 0x0A && checkType <= 0x0C) return 32;
    if (checkType >= 0x0D && checkType <= 0x0F) return 64;
    return 0;
  }

  function decompressXZ(bytes) {
    if (bytes.length < 12) throw new Error('XZ data too short');
    // Verify XZ magic: FD 37 7A 58 5A 00
    const magic = [0xFD, 0x37, 0x7A, 0x58, 0x5A, 0x00];
    for (let i = 0; i < 6; i++) {
      if (bytes[i] !== magic[i]) throw new Error('Not a valid XZ stream');
    }

    const checkType = bytes[7] & 0x0F;
    const checkSize = checkSizeForType(checkType);
    const out = [];
    const posObj = { pos: 12 };
    const lzma = new LzmaDecoder();

    while (posObj.pos < bytes.length) {
      const headerSizeByte = bytes[posObj.pos];
      if (headerSizeByte === 0x00) break; // Reached XZ Index -> done!

      const blockHeaderStart = posObj.pos;
      const blockHeaderSize = (headerSizeByte + 1) * 4;
      posObj.pos++;

      const blockFlags = bytes[posObj.pos++];
      const numFilters = (blockFlags & 0x03) + 1;
      if (blockFlags & 0x40) readVarint(bytes, posObj); // compressed size
      if (blockFlags & 0x80) readVarint(bytes, posObj); // uncompressed size

      let hasLzma2 = false;
      for (let f = 0; f < numFilters; f++) {
        const filterId = readVarint(bytes, posObj);
        const propsSize = readVarint(bytes, posObj);
        if (filterId === 0x21) hasLzma2 = true;
        posObj.pos += propsSize;
      }
      if (!hasLzma2) throw new Error('XZ block does not contain LZMA2 filter');

      // Advance to end of block header
      posObj.pos = blockHeaderStart + blockHeaderSize;
      const compressedStart = posObj.pos;

      // Decode LZMA2 chunks
      while (posObj.pos < bytes.length) {
        const ctrl = bytes[posObj.pos++];
        if (ctrl === 0x00) {
          break; // End of LZMA2 stream
        } else if (ctrl === 0x01 || ctrl === 0x02) {
          // Uncompressed chunk
          const size = ((bytes[posObj.pos] << 8) | bytes[posObj.pos + 1]) + 1;
          posObj.pos += 2;
          for (let i = 0; i < size; i++) out.push(bytes[posObj.pos++]);
        } else if (ctrl >= 0x80) {
          const resetMode = (ctrl >> 5) & 0x03;
          const unpackSize = (((ctrl & 0x1F) << 16) | (bytes[posObj.pos] << 8) | bytes[posObj.pos + 1]) + 1;
          posObj.pos += 2;
          const packSize = ((bytes[posObj.pos] << 8) | bytes[posObj.pos + 1]) + 1;
          posObj.pos += 2;

          if (resetMode >= 2) {
            const props = bytes[posObj.pos++];
            lzma.setProps(props);
          } else if (resetMode === 1) {
            lzma.resetState();
          }

          const chunkEnd = posObj.pos + packSize;
          lzma.decodeChunk(bytes, posObj.pos, chunkEnd, out, unpackSize);
          posObj.pos = chunkEnd;
        } else {
          throw new Error(`Invalid LZMA2 control byte: 0x${ctrl.toString(16)}`);
        }
      }

      // Skip 4-byte alignment padding + block check
      const compressedLen = posObj.pos - compressedStart;
      const pad = (4 - (compressedLen & 3)) & 3;
      posObj.pos += pad + checkSize;
    }

    return new Uint8Array(out);
  }

  function decompressLzmaAlone(bytes) {
    if (bytes.length < 13) throw new Error('LZMA-alone data too short');
    const props = bytes[0];
    let unpackSize = 0;
    for (let i = 0; i < 4; i++) unpackSize |= bytes[5 + i] << (i * 8);
    unpackSize >>>= 0;
    if (unpackSize === 0xFFFFFFFF) unpackSize = 262144; // fallback cap for unknown size
    const lzma = new LzmaDecoder();
    lzma.setProps(props);
    const out = [];
    lzma.decodeChunk(bytes, 13, bytes.length, out, unpackSize);
    return new Uint8Array(out);
  }

  function decompressVialDef(bytes) {
    const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    if (u8.length >= 6 && u8[0] === 0xFD && u8[1] === 0x37 && u8[2] === 0x7A && u8[3] === 0x58 && u8[4] === 0x5A && u8[5] === 0x00) {
      return decompressXZ(u8);
    }
    return decompressLzmaAlone(u8);
  }

  global.ErgoKeebXZ = { decompressXZ, decompressLzmaAlone, decompressVialDef };
})(window);
