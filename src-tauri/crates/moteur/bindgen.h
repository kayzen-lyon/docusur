/* libclang seul est livré sans ses en-têtes : ce type y manque, et mupdf-rs en
   a besoin. Même définition que le stddef.h de clang. */
typedef struct {
  long long __ll __attribute__((__aligned__(__alignof__(long long))));
  long double __ld __attribute__((__aligned__(__alignof__(long double))));
} max_align_t;
