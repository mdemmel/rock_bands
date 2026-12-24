# Reference results for the Matrix Lab tests, from R's Matrix package
# (CHOLMOD). Run from the project folder:
#
#   Rscript scripts/lab-reference.R
#
# It writes tests/fixtures/lab-reference.json. The tests only read that file,
# so R is not needed to run them (or to build the site). Reverse
# Cuthill–McKee references come from scripts/lab-reference-rcm.mjs, run
# afterwards on the graphs written here.
suppressMessages({ library(Matrix); library(jsonlite) })

undirected <- function(n, i, j) {
  keep <- i != j
  A <- sparseMatrix(i = c(i[keep], j[keep]), j = c(j[keep], i[keep]), x = 1, dims = c(n, n))
  A@x[] <- 1  # duplicates summed above; back to a pattern
  A
}
random_graph <- function(n, p, seed) {
  set.seed(seed)
  U <- which(upper.tri(matrix(0, n, n)) & matrix(runif(n * n), n, n) < p, arr.ind = TRUE)
  undirected(n, U[, 1], U[, 2])
}
grid_graph <- function(r, c) {
  id <- function(a, b) (a - 1) * c + b
  e <- rbind(
    do.call(rbind, lapply(1:r, function(a) if (c > 1) cbind(id(a, 1:(c - 1)), id(a, 2:c)))),
    do.call(rbind, lapply(1:(r - 1), function(a) cbind(id(a, 1:c), id(a + 1, 1:c))))
  )
  undirected(r * c, e[, 1], e[, 2])
}

cases <- list(
  star_centre_first = undirected(7, rep(1, 6), 2:7),
  star_centre_last = undirected(7, 1:6, rep(7, 6)),
  shuffled_path = { p <- c(7, 3, 10, 1, 5, 9, 2, 8, 4, 6); undirected(10, p[1:9], p[2:10]) },
  grid_5x6 = grid_graph(5, 6),
  random_40 = random_graph(40, 0.08, 1),
  random_73 = random_graph(73, 0.05, 2),
  random_73_dense = random_graph(73, 0.15, 3),
  disconnected = undirected(12, c(1, 2, 3, 5, 6, 9), c(2, 3, 4, 6, 7, 10))
)

out <- lapply(cases, function(A) {
  n <- nrow(A)
  # M = D - A + alpha I with alpha = 1
  M <- forceSymmetric(as(Diagonal(n, rowSums(A)) - A + Diagonal(n), "generalMatrix"))
  amd <- Cholesky(M, perm = TRUE, LDL = FALSE, super = FALSE)
  stopifnot(amd@type[1] == 2L)  # CHOLMOD ordering 2 = AMD
  nat <- Cholesky(M, perm = FALSE, LDL = FALSE, super = FALSE)
  stopifnot(length(nat@perm) == 0L)  # no permutation applied
  s <- summary(as(triu(A, 1), "generalMatrix"))

  # Factor B = P M P' with the AMD permutation and no further permutation,
  # and check that this is the factor R's own Cholesky(M, perm = TRUE) holds:
  # i.e. that R's convention is B = M[perm, perm] = L L'.
  p1 <- amd@perm + 1L
  B <- forceSymmetric(as(M[p1, p1], "generalMatrix"))
  chB <- Cholesky(B, perm = FALSE, LDL = FALSE, super = FALSE)
  stopifnot(length(chB@perm) == 0L)
  LB <- expand1(chB, "L")
  stopifnot(max(abs(LB - expand1(amd, "L"))) < 1e-12)
  l <- summary(as(LB, "generalMatrix"))
  list(
    n = n,
    upper = unname(cbind(s$i - 1, s$j - 1)),
    amd_perm = amd@perm,
    amd_nnz_l = nnzero(expand1(amd, "L")),
    natural_nnz_l = nnzero(expand1(nat, "L")),
    amd_l = unname(cbind(l$i - 1, l$j - 1, l$x))
  )
})

out$`_about` <- list(
  generated_by = "scripts/lab-reference.R",
  r = R.version.string,
  Matrix = as.character(packageVersion("Matrix"))
)
write_json(out, "tests/fixtures/lab-reference.json", auto_unbox = TRUE, digits = NA, pretty = FALSE)
cat("wrote tests/fixtures/lab-reference.json\n")
