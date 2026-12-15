# tree-sitter-peeper

Tree-sitter grammar for the current Peeper language revision.

## Current coverage

- imports
- top-level `let` / `const`
- `struct`, `interface`, and payload-aware `enum` declarations
- `impl T { ... }`
- plain function declarations
- generic type/function syntax with `<T>`
- `let` / `let mut`
- blocks, `if` / `else` and `match` as expressions, including in constant initializers
- `Enum::Variant::(value)` construction and `is` case tests
- `match` arms with constant names, payload patterns, and `_` as a fallback
- `let .{ field, field as name, _ } = value;`, `value orelse fallback`, and `&` / `&mut` borrow expressions
- `*T` owned pointer types, `rawptr`, and `?T` optionals
- array literals and indexing
- postfix `++` / `--`
- named struct literals such as `Point::{ x = 1, y = 2 }`
- inferred struct literals: `.{ x = 1, y = 2 }`
- field access and method calls
- `comptime` parameters and prefix expressions
- structural `struct` / `interface` / `enum` type expressions
- `!!`, `??`, `catch`

## Struct literals

Named struct literals use `Type::{ field = value }`. Inferred literals use `.{ field = value }`. Named types may be generic or `::`-qualified, as in `pkg::Box::<i32>::{ value = 1 }`.

The `::` distinguishes a named literal from a block, so `if Point::{ x = 1 }.ready() {}` parses without parentheses. An enum payload can use either form, as in `Result::<Point>::Ok::(Point::{ x = 1 })` or `Result::<Point>::Ok::(.{ x = 1 })`.

## File extension

The grammar is configured for `.peep` files.

## Development

```bash
tree-sitter generate
tree-sitter test
```

To validate the grammar against the compiler sample file:

```bash
tree-sitter parse ../compiler/test_programs/constants/run_constant_references/main.peep
```
