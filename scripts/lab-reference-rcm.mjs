// Pure reverse Cuthill–McKee permutations for the Matrix Lab tests, from the
// GENRCM routine in R's spam package (spam's own `ordering()` cannot be used:
// its Cholesky reorders the RCM result by an elimination-tree postorder).
//
// One-off setup (needs a Fortran compiler):
//   1. Download the spam source (e.g. spam_2.11-4.tar.gz from CRAN) and copy
//      the subroutines genrcm, rcm, root_find, level_set and degree from
//      src/cholmodified.f into genrcm.f.
//   2. Compile them with a driver that reads "n nnz", adj_row (n + 1) and
//      adj (nnz), 1-based without the diagonal, and prints the permutation:
//        program driver
//          integer :: n, nnz
//          integer, allocatable :: adj_row(:), adj(:), perm(:)
//          read *, n, nnz
//          allocate(adj_row(n + 1), adj(max(nnz, 1)), perm(n))
//          read *, adj_row
//          if (nnz > 0) read *, adj(1:nnz)
//          call genrcm(n, nnz, adj_row, adj, perm)
//          print '(*(i0,:," "))', perm
//        end program driver
//      gfortran -std=legacy -o genrcm driver.f90 genrcm.f
//
// Then, after scripts/lab-reference.R:
//   node scripts/lab-reference-rcm.mjs /path/to/genrcm
// writes tests/fixtures/lab-reference-rcm.json.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const bin = process.argv[2];
if (!bin) throw new Error('usage: node scripts/lab-reference-rcm.mjs /path/to/genrcm');
const cases = JSON.parse(readFileSync('tests/fixtures/lab-reference.json', 'utf8'));
const out = { _about: { generated_by: 'scripts/lab-reference-rcm.mjs', routine: 'spam 2.11-4 GENRCM (src/cholmodified.f)' } };
for (const [name, c] of Object.entries(cases)) {
  if (name === '_about') continue;
  const cols = Array.from({ length: c.n }, () => []);
  for (const [i, j] of c.upper) {
    cols[i].push(j);
    cols[j].push(i);
  }
  cols.forEach((l) => l.sort((a, b) => a - b));
  const rowPtr = [1];
  for (const l of cols) rowPtr.push(rowPtr.at(-1) + l.length);
  const input = `${c.n} ${rowPtr.at(-1) - 1}\n${rowPtr.join(' ')}\n${cols.flat().map((x) => x + 1).join(' ')}\n`;
  out[name] = execFileSync(bin, { input }).toString().trim().split(/\s+/).map((x) => Number(x) - 1);
}
writeFileSync('tests/fixtures/lab-reference-rcm.json', JSON.stringify(out));
console.log('wrote tests/fixtures/lab-reference-rcm.json');
