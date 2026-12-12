#include "tree_sitter/parser.h"

#include <wctype.h>

enum TokenType {
  NUMBER_ENDING_IN_DOT,
};

void *tree_sitter_peeper_external_scanner_create(void) { return NULL; }

void tree_sitter_peeper_external_scanner_destroy(void *payload) {}

unsigned tree_sitter_peeper_external_scanner_serialize(void *payload, char *buffer) {
  return 0;
}

void tree_sitter_peeper_external_scanner_deserialize(void *payload, const char *buffer,
                                                     unsigned length) {}

static bool is_digit(int32_t c) { return c >= '0' && c <= '9'; }

static bool is_space(int32_t c) {
  return iswspace(c) || c == 0xFEFF || c == 0x2060 || c == 0x200B;
}

// `1.`: decimal digits, then a `.` that is followed by none of a digit (the
// grammar's own token reads `1.5`), a second `.` (`1..2`, `3...`) or a name
// (`4.f64` selects). Seeing past the `.` is what a grammar token cannot do.
bool tree_sitter_peeper_external_scanner_scan(void *payload, TSLexer *lexer,
                                              const bool *valid_symbols) {
  if (!valid_symbols[NUMBER_ENDING_IN_DOT]) {
    return false;
  }
  while (is_space(lexer->lookahead)) {
    lexer->advance(lexer, true);
  }
  if (!is_digit(lexer->lookahead)) {
    return false;
  }
  if (lexer->lookahead == '0') {
    lexer->advance(lexer, false);
    switch (lexer->lookahead | 0x20) {
      case 'x':
      case 'o':
      case 'b':
        return false;
    }
  }
  for (;;) {
    if (is_digit(lexer->lookahead)) {
      lexer->advance(lexer, false);
    } else if (lexer->lookahead == '_') {
      lexer->advance(lexer, false);
      if (!is_digit(lexer->lookahead)) {
        return false;
      }
    } else {
      break;
    }
  }
  if (lexer->lookahead != '.') {
    return false;
  }
  lexer->advance(lexer, false);
  int32_t after = lexer->lookahead;
  bool letter = (after >= 'a' && after <= 'z') || (after >= 'A' && after <= 'Z');
  bool name = letter || after == '_' || after >= 128;
  if (after == '.' || is_digit(after) || name) {
    return false;
  }
  lexer->result_symbol = NUMBER_ENDING_IN_DOT;
  return true;
}
