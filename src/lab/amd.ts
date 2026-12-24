/**
 * Approximate minimum degree (AMD) ordering: a line-by-line TypeScript port
 * of AMD_2, AMD_postorder and AMD_post_tree from SuiteSparse AMD (as bundled
 * with the R Matrix package 1.7-6), so that it chooses the same pivots, with
 * the same tie-breaking, as the C code. Only the debugging and statistics
 * code is left out.
 *
 * ---------------------------------------------------------------------------
 * AMD, Copyright (c), 1996-2022, Timothy A. Davis, Patrick R. Amestoy, and
 * Iain S. Duff.  All Rights Reserved.
 *
 * Redistribution and use in source and binary forms, with or without
 * modification, are permitted provided that the following conditions are met:
 *     * Redistributions of source code must retain the above copyright
 *       notice, this list of conditions and the following disclaimer.
 *     * Redistributions in binary form must reproduce the above copyright
 *       notice, this list of conditions and the following disclaimer in the
 *       documentation and/or other materials provided with the distribution.
 *     * Neither the name of the organizations to which the authors are
 *       affiliated, nor the names of its contributors may be used to endorse
 *       or promote products derived from this software without specific prior
 *       written permission.
 *
 * THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"
 * AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
 * IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE
 * ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDERS BE LIABLE FOR ANY
 * DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES
 * (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR
 * SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER
 * CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT
 * LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY
 * OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH
 * DAMAGE.
 * ---------------------------------------------------------------------------
 */

const EMPTY = -1;
const FLIP = (i: number) => -i - 2;
/** Int_MAX of the 32-bit integer version that CHOLMOD in R uses. */
const INT_MAX = 2147483647;

/** AMD's defaults, which CHOLMOD passes unchanged: dense = 10, aggressive absorption on. */
export const AMD_DEFAULT_DENSE = 10;
export const AMD_DEFAULT_AGGRESSIVE = true;

function clearFlag(wflg: number, wbig: number, W: Int32Array, n: number): number {
  if (wflg < 2 || wflg >= wbig) {
    for (let x = 0; x < n; x++) if (W[x] !== 0) W[x] = 1;
    wflg = 2;
  }
  return wflg;
}

/**
 * AMD_2. `colPtr`/`rowIdx` hold the pattern of a symmetric matrix with both
 * triangles and no diagonal (rows sorted within each column, as CHOLMOD
 * builds it). Returns Last: Last[k] = the k-th pivot.
 *
 * The workspace size iwlen = nnz + nnz/2 + n matches the elbow room CHOLMOD
 * allocates, so even garbage collection happens at the same points.
 */
export function amdOrder(
  n: number,
  colPtr: ArrayLike<number>,
  rowIdx: ArrayLike<number>,
  options: { dense?: number; aggressive?: boolean } = {},
): Int32Array {
  const cnz = colPtr[n]!;
  const iwlen = cnz + Math.floor(cnz / 2) + n;
  const Pe = new Int32Array(n);
  const Iw = new Int32Array(Math.max(iwlen, 1));
  const Len = new Int32Array(n);
  for (let j = 0; j < n; j++) {
    Pe[j] = colPtr[j]!;
    Len[j] = colPtr[j + 1]! - colPtr[j]!;
  }
  for (let p = 0; p < cnz; p++) Iw[p] = rowIdx[p]!;
  let pfree = cnz;

  const Nv = new Int32Array(n);
  const Next = new Int32Array(n);
  const Last = new Int32Array(n);
  const Head = new Int32Array(n);
  const Elen = new Int32Array(n);
  const Degree = new Int32Array(n);
  const W = new Int32Array(n);

  let deg: number, degme: number, dext: number, e: number, elenme: number, eln: number, i: number, ilast: number, inext: number;
  let j: number, jlast: number, jnext: number, k: number, knt1: number, knt2: number, knt3: number, lenj: number, ln: number;
  let me: number, mindeg: number, nel: number, nleft: number, nvi: number, nvj: number, nvpiv: number, slenme: number;
  let we: number, wflg: number, wnvi: number, ok: boolean, hash: number;
  let p: number, p1: number, p2: number, p3: number, p4: number, pdst: number, pend: number, pj: number, pme: number;
  let pme1: number, pme2: number, pn: number, psrc: number;

  let lemax = 0;
  me = EMPTY;
  mindeg = 0;
  nel = 0;

  const alpha = options.dense ?? AMD_DEFAULT_DENSE;
  const aggressive = options.aggressive ?? AMD_DEFAULT_AGGRESSIVE;
  let dense = alpha < 0 ? n - 2 : Math.trunc(alpha * Math.sqrt(n));
  dense = Math.max(16, dense);
  dense = Math.min(n, dense);

  for (i = 0; i < n; i++) {
    Last[i] = EMPTY;
    Head[i] = EMPTY;
    Next[i] = EMPTY;
    Nv[i] = 1;
    W[i] = 1;
    Elen[i] = 0;
    Degree[i] = Len[i]!;
  }
  const wbig = INT_MAX - n;
  wflg = clearFlag(0, wbig, W, n);

  // Initialise the degree lists; dense and empty rows are eliminated at once.
  for (i = 0; i < n; i++) {
    deg = Degree[i]!;
    if (deg === 0) {
      Elen[i] = FLIP(1);
      nel++;
      Pe[i] = EMPTY;
      W[i] = 0;
    } else if (deg > dense) {
      Nv[i] = 0;
      Elen[i] = EMPTY;
      nel++;
      Pe[i] = EMPTY;
    } else {
      inext = Head[deg]!;
      if (inext !== EMPTY) Last[inext] = i;
      Next[i] = inext;
      Head[deg] = i;
    }
  }

  while (nel < n) {
    // Get the pivot of minimum degree.
    for (deg = mindeg; deg < n; deg++) {
      me = Head[deg]!;
      if (me !== EMPTY) break;
    }
    mindeg = deg;
    inext = Next[me]!;
    if (inext !== EMPTY) Last[inext] = EMPTY;
    Head[deg] = inext;
    elenme = Elen[me]!;
    nvpiv = Nv[me]!;
    nel += nvpiv;

    // Construct the new element in place, or at the end of Iw.
    Nv[me] = -nvpiv;
    degme = 0;
    if (elenme === 0) {
      pme1 = Pe[me]!;
      pme2 = pme1 - 1;
      for (p = pme1; p <= pme1 + Len[me]! - 1; p++) {
        i = Iw[p]!;
        nvi = Nv[i]!;
        if (nvi > 0) {
          degme += nvi;
          Nv[i] = -nvi;
          Iw[++pme2] = i;
          ilast = Last[i]!;
          inext = Next[i]!;
          if (inext !== EMPTY) Last[inext] = ilast;
          if (ilast !== EMPTY) Next[ilast] = inext;
          else Head[Degree[i]!] = inext;
        }
      }
    } else {
      p = Pe[me]!;
      pme1 = pfree;
      slenme = Len[me]! - elenme;
      for (knt1 = 1; knt1 <= elenme + 1; knt1++) {
        if (knt1 > elenme) {
          e = me;
          pj = p;
          ln = slenme;
        } else {
          e = Iw[p++]!;
          pj = Pe[e]!;
          ln = Len[e]!;
        }
        for (knt2 = 1; knt2 <= ln; knt2++) {
          i = Iw[pj++]!;
          nvi = Nv[i]!;
          if (nvi > 0) {
            if (pfree >= iwlen) {
              // Compress Iw (garbage collection).
              Pe[me] = p;
              Len[me] = Len[me]! - knt1;
              if (Len[me] === 0) Pe[me] = EMPTY;
              Pe[e] = pj;
              Len[e] = ln - knt2;
              if (Len[e] === 0) Pe[e] = EMPTY;
              for (j = 0; j < n; j++) {
                pn = Pe[j]!;
                if (pn >= 0) {
                  Pe[j] = Iw[pn]!;
                  Iw[pn] = FLIP(j);
                }
              }
              psrc = 0;
              pdst = 0;
              pend = pme1 - 1;
              while (psrc <= pend) {
                j = FLIP(Iw[psrc++]!);
                if (j >= 0) {
                  Iw[pdst] = Pe[j]!;
                  Pe[j] = pdst++;
                  lenj = Len[j]!;
                  for (knt3 = 0; knt3 <= lenj - 2; knt3++) Iw[pdst++] = Iw[psrc++]!;
                }
              }
              p1 = pdst;
              for (psrc = pme1; psrc <= pfree - 1; psrc++) Iw[pdst++] = Iw[psrc]!;
              pme1 = p1;
              pfree = pdst;
              pj = Pe[e]!;
              p = Pe[me]!;
            }
            degme += nvi;
            Nv[i] = -nvi;
            Iw[pfree++] = i;
            ilast = Last[i]!;
            inext = Next[i]!;
            if (inext !== EMPTY) Last[inext] = ilast;
            if (ilast !== EMPTY) Next[ilast] = inext;
            else Head[Degree[i]!] = inext;
          }
        }
        if (e !== me) {
          Pe[e] = FLIP(me);
          W[e] = 0;
        }
      }
      pme2 = pfree - 1;
    }
    Degree[me] = degme;
    Pe[me] = pme1;
    Len[me] = pme2 - pme1 + 1;
    Elen[me] = FLIP(nvpiv + degme);

    // Compute |Le \ Lme| for all elements.
    wflg = clearFlag(wflg, wbig, W, n);
    for (pme = pme1; pme <= pme2; pme++) {
      i = Iw[pme]!;
      eln = Elen[i]!;
      if (eln > 0) {
        nvi = -Nv[i]!;
        wnvi = wflg - nvi;
        for (p = Pe[i]!; p <= Pe[i]! + eln - 1; p++) {
          e = Iw[p]!;
          we = W[e]!;
          if (we >= wflg) we -= nvi;
          else if (we !== 0) we = Degree[e]! + wnvi;
          W[e] = we;
        }
      }
    }

    // Degree update and element absorption.
    for (pme = pme1; pme <= pme2; pme++) {
      i = Iw[pme]!;
      p1 = Pe[i]!;
      p2 = p1 + Elen[i]! - 1;
      pn = p1;
      hash = 0;
      deg = 0;
      if (aggressive) {
        for (p = p1; p <= p2; p++) {
          e = Iw[p]!;
          we = W[e]!;
          if (we !== 0) {
            dext = we - wflg;
            if (dext > 0) {
              deg += dext;
              Iw[pn++] = e;
              hash += e;
            } else {
              Pe[e] = FLIP(me);
              W[e] = 0;
            }
          }
        }
      } else {
        for (p = p1; p <= p2; p++) {
          e = Iw[p]!;
          we = W[e]!;
          if (we !== 0) {
            dext = we - wflg;
            deg += dext;
            Iw[pn++] = e;
            hash += e;
          }
        }
      }
      Elen[i] = pn - p1 + 1;
      p3 = pn;
      p4 = p1 + Len[i]!;
      for (p = p2 + 1; p < p4; p++) {
        j = Iw[p]!;
        nvj = Nv[j]!;
        if (nvj > 0) {
          deg += nvj;
          Iw[pn++] = j;
          hash += j;
        }
      }
      if (Elen[i] === 1 && p3 === pn) {
        // Mass elimination.
        Pe[i] = FLIP(me);
        nvi = -Nv[i]!;
        degme -= nvi;
        nvpiv += nvi;
        nel += nvi;
        Nv[i] = 0;
        Elen[i] = EMPTY;
      } else {
        Degree[i] = Math.min(Degree[i]!, deg);
        Iw[pn] = Iw[p3]!;
        Iw[p3] = Iw[p1]!;
        Iw[p1] = me;
        Len[i] = pn - p1 + 1;
        hash = hash % n; // hash is a nonnegative sum of indices, as UInt in C
        j = Head[hash]!;
        if (j <= EMPTY) {
          Next[i] = FLIP(j);
          Head[hash] = FLIP(i);
        } else {
          Next[i] = Last[j]!;
          Last[j] = i;
        }
        Last[i] = hash;
      }
    }
    Degree[me] = degme;
    lemax = Math.max(lemax, degme);
    wflg += lemax;
    wflg = clearFlag(wflg, wbig, W, n);

    // Supervariable detection.
    for (pme = pme1; pme <= pme2; pme++) {
      i = Iw[pme]!;
      if (Nv[i]! < 0) {
        hash = Last[i]!;
        j = Head[hash]!;
        if (j === EMPTY) {
          i = EMPTY;
        } else if (j < EMPTY) {
          i = FLIP(j);
          Head[hash] = EMPTY;
        } else {
          i = Last[j]!;
          Last[j] = EMPTY;
        }
        while (i !== EMPTY && Next[i] !== EMPTY) {
          ln = Len[i]!;
          eln = Elen[i]!;
          for (p = Pe[i]! + 1; p <= Pe[i]! + ln - 1; p++) W[Iw[p]!] = wflg;
          jlast = i;
          j = Next[i]!;
          while (j !== EMPTY) {
            ok = Len[j] === ln && Elen[j] === eln;
            for (p = Pe[j]! + 1; ok && p <= Pe[j]! + ln - 1; p++) if (W[Iw[p]!] !== wflg) ok = false;
            if (ok) {
              Pe[j] = FLIP(i);
              Nv[i] = Nv[i]! + Nv[j]!;
              Nv[j] = 0;
              Elen[j] = EMPTY;
              j = Next[j]!;
              Next[jlast] = j;
            } else {
              jlast = j;
              j = Next[j]!;
            }
          }
          wflg++;
          i = Next[i]!;
        }
      }
    }

    // Restore degree lists and remove nonprincipal supervariables from the element.
    p = pme1;
    nleft = n - nel;
    for (pme = pme1; pme <= pme2; pme++) {
      i = Iw[pme]!;
      nvi = -Nv[i]!;
      if (nvi > 0) {
        Nv[i] = nvi;
        deg = Degree[i]! + degme - nvi;
        deg = Math.min(deg, nleft - nvi);
        inext = Head[deg]!;
        if (inext !== EMPTY) Last[inext] = i;
        Next[i] = inext;
        Last[i] = EMPTY;
        Head[deg] = i;
        mindeg = Math.min(mindeg, deg);
        Degree[i] = deg;
        Iw[p++] = i;
      }
    }
    Nv[me] = nvpiv;
    Len[me] = p - pme1;
    if (Len[me] === 0) {
      Pe[me] = EMPTY;
      W[me] = 0;
    }
    if (elenme !== 0) pfree = p;
  }

  // Postordering.
  for (i = 0; i < n; i++) Pe[i] = FLIP(Pe[i]!);
  for (i = 0; i < n; i++) Elen[i] = FLIP(Elen[i]!);
  for (i = 0; i < n; i++) {
    if (Nv[i] === 0) {
      j = Pe[i]!;
      if (j === EMPTY) continue;
      while (Nv[j] === 0) j = Pe[j]!;
      e = j;
      j = i;
      while (Nv[j] === 0) {
        jnext = Pe[j]!;
        Pe[j] = e;
        j = jnext;
      }
    }
  }
  amdPostorder(n, Pe, Nv, Elen, W, Head, Next, Last);

  for (k = 0; k < n; k++) {
    Head[k] = EMPTY;
    Next[k] = EMPTY;
  }
  for (e = 0; e < n; e++) {
    k = W[e]!;
    if (k !== EMPTY) Head[k] = e;
  }
  nel = 0;
  for (k = 0; k < n; k++) {
    e = Head[k]!;
    if (e === EMPTY) break;
    Next[e] = nel;
    nel += Nv[e]!;
  }
  for (i = 0; i < n; i++) {
    if (Nv[i] === 0) {
      e = Pe[i]!;
      if (e !== EMPTY) {
        Next[i] = Next[e]!;
        Next[e] = Next[e]! + 1;
      } else {
        Next[i] = nel++;
      }
    }
  }
  for (i = 0; i < n; i++) {
    k = Next[i]!;
    Last[k] = i;
  }
  return Last;
}

/** AMD_postorder: postorder the assembly tree, each node's largest child last. */
function amdPostorder(
  nn: number,
  Parent: Int32Array,
  Nv: Int32Array,
  Fsize: Int32Array,
  Order: Int32Array,
  Child: Int32Array,
  Sibling: Int32Array,
  Stack: Int32Array,
) {
  let j: number, f: number, fprev: number, maxfrsize: number, bigfprev: number, bigf: number, fnext: number, frsize: number;
  for (j = 0; j < nn; j++) {
    Child[j] = EMPTY;
    Sibling[j] = EMPTY;
  }
  for (j = nn - 1; j >= 0; j--) {
    if (Nv[j]! > 0) {
      const parent = Parent[j]!;
      if (parent !== EMPTY) {
        Sibling[j] = Child[parent]!;
        Child[parent] = j;
      }
    }
  }
  for (let i = 0; i < nn; i++) {
    if (Nv[i]! > 0 && Child[i] !== EMPTY) {
      fprev = EMPTY;
      maxfrsize = EMPTY;
      bigfprev = EMPTY;
      bigf = EMPTY;
      for (f = Child[i]!; f !== EMPTY; f = Sibling[f]!) {
        frsize = Fsize[f]!;
        if (frsize >= maxfrsize) {
          maxfrsize = frsize;
          bigfprev = fprev;
          bigf = f;
        }
        fprev = f;
      }
      fnext = Sibling[bigf]!;
      if (fnext !== EMPTY) {
        if (bigfprev === EMPTY) Child[i] = fnext;
        else Sibling[bigfprev] = fnext;
        Sibling[bigf] = EMPTY;
        Sibling[fprev] = bigf;
      }
    }
  }
  for (let i = 0; i < nn; i++) Order[i] = EMPTY;
  let k = 0;
  for (let i = 0; i < nn; i++) {
    if (Parent[i] === EMPTY && Nv[i]! > 0) k = amdPostTree(i, k, Child, Sibling, Order, Stack);
  }
}

/** AMD_post_tree: non-recursive depth-first postorder of one tree. */
function amdPostTree(root: number, k: number, Child: Int32Array, Sibling: Int32Array, Order: Int32Array, Stack: Int32Array): number {
  let head = 0;
  Stack[0] = root;
  while (head >= 0) {
    const i = Stack[head]!;
    if (Child[i] !== EMPTY) {
      for (let f = Child[i]!; f !== EMPTY; f = Sibling[f]!) head++;
      let h = head;
      for (let f = Child[i]!; f !== EMPTY; f = Sibling[f]!) Stack[h--] = f;
      Child[i] = EMPTY;
    } else {
      head--;
      Order[i] = k++;
    }
  }
  return k;
}
