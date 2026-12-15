// As the compiler's `Precedence`, loosest first.
const PREC = {
  orelse: 1,
  catch: 2,
  pipe: 2,
  coalesce: 3,
  or: 4,
  and: 5,
  bit_or: 6,
  bit_xor: 7,
  bit_and: 8,
  equality: 9,
  comparison: 10,
  range: 10,
  shift: 11,
  sum: 12,
  product: 13,
  cast: 14,
  prefix: 15,
  postfix: 16,
};

const NUMBER_POSTFIX = /[iuf](?:[0-9](?:[0-9]|_[0-9])*)?/;

const HEX_NUMBER = new RegExp(
  String.raw`0[xX][0-9A-Fa-f](?:[0-9A-Fa-f]|_[0-9A-Fa-f])*` +
  String.raw`(?:_?${NUMBER_POSTFIX.source})?`
);

const OCT_NUMBER = new RegExp(
  String.raw`0[oO][0-7](?:[0-7]|_[0-7])*` +
  String.raw`(?:_?${NUMBER_POSTFIX.source})?`
);

const BIN_NUMBER = new RegExp(
  String.raw`0[bB][01](?:[01]|_[01])*` +
  String.raw`(?:_?${NUMBER_POSTFIX.source})?`
);

const DEC_NUMBER = new RegExp(
  String.raw`[0-9](?:[0-9]|_[0-9])*` +
  String.raw`(?:${NUMBER_POSTFIX.source})?`
);

const FLOAT_NUMBER = new RegExp(
  String.raw`[0-9](?:[0-9]|_[0-9])*` +
  String.raw`(?:\.[0-9](?:[0-9]|_[0-9])*)?` +
  String.raw`(?:[eE][+-]?[0-9](?:[0-9]|_[0-9])*)?` +
  String.raw`(?:${NUMBER_POSTFIX.source})?`
);

// What the compiler reads as one number token, valid or not: letters and
// digits after a number make one bad number (`1abc`, `0xFG`, `06_x`), not a
// number then a name. A valid number of the same length wins (rule order).
const ANY_NUMBER = new RegExp(
  String.raw`[0-9][0-9A-Za-z_]*` +
  String.raw`(?:\.[0-9][0-9A-Za-z_]*)?` +
  String.raw`(?:[eE][+-][0-9][0-9A-Za-z_]*)?`
);

const IMAG_NUMBER = new RegExp(
  String.raw`[0-9](?:[0-9]|_[0-9])*` +
  String.raw`(?:\.[0-9](?:[0-9]|_[0-9])*)?` +
  String.raw`(?:[eE][+-]?[0-9](?:[0-9]|_[0-9])*)?i`
);
export default grammar({
  name: "peeper",

  word: ($) => $.identifier,

  externals: ($) => [$._number_ending_in_dot],

  extras: ($) => [
    /[\s\uFEFF\u2060\u200B]/,
    $.doc_comment,
    $.line_comment,
    $.block_comment,
  ],

  supertypes: ($) => [$.statement, $.expression, $.type],

  conflicts: ($) => [
    [$.expression, $.named_type],
    [$.expression, $.type],
    [$.expression, $.generic_type],
    [$.expression, $.lambda_parameter],
    [$.expression, $.lambda_parameter, $.named_type],
    [$.type, $.function_type_parameter],
    [$.lambda_parameter, $.named_type],
    [$.lambda_parameter, $.type],
    [$.named_type, $.generic_type],
    [$.generic_type, $.variant_case],
    // After `Point::`, a `{` begins a literal, a `<` type arguments, a `(` a
    // value given to the path, a name a path.
    [$.generic_path, $.named_type, $.scoped_identifier, $.path_value],
    // `[4]` is a literal, or the length of `[4]i32`: the token after `]`
    // tells them apart.
    [$.expression, $.array_length],
    [$.array_literal, $.slice_type],
  ],

  rules: {
    source_file: ($) => repeat($.top_level_item),

    let: () => "let",
    is: () => "is",
    in: () => "in",
    move: () => "move",
    comptime: () => "comptime",
    const: () => "const",
    mut: () => "mut",
    self: () => "self",
    iface: () => "iface",

    top_level_item: ($) =>
      choice(
        $.import_declaration,
        $.type_declaration,
        seq(repeat(field("attribute", $.attribute)), $.let_declaration),
        seq(repeat(field("attribute", $.attribute)), $.const_declaration),
        seq(repeat(field("attribute", $.attribute)), $.struct_declaration),
        seq(repeat(field("attribute", $.attribute)), $.interface_declaration),
        seq(repeat(field("attribute", $.attribute)), $.enum_declaration),
        $.function_declaration,
      ),

    import_declaration: ($) =>
      seq(
        "import",
        field(
          "path",
          choice($.string_literal, $.identifier, $.scoped_identifier),
        ),
        optional(seq("as", field("alias", $.identifier))),
        optional(";"),
      ),

    let_declaration: ($) => seq($.let_clause, optional(";")),

    const_declaration: ($) =>
      seq(
        $.const,
        field("name", $.identifier),
        optional(seq(":", field("type", $.type))),
        optional(seq("=", field("value", $.expression))),
        optional(";"),
      ),

    type_declaration: ($) =>
      seq(
        repeat(field("attribute", $.attribute)),
        "type",
        field("name", $.identifier),
        optional(field("type_parameters", $.type_parameter_list)),
        optional("="),
        field("type", $.type),
        optional(";"),
      ),

    struct_declaration: ($) =>
      seq(
        "struct",
        field("name", $.identifier),
        optional(field("type_parameters", $.type_parameter_list)),
        "{",
        optional(commaSep1($.field_declaration)),
        optional(","),
        "}",
        optional(";"),
      ),

    interface_declaration: ($) =>
      seq(
        $.iface,
        field("name", $.identifier),
        optional(field("type_parameters", $.type_parameter_list)),
        "{",
        optional(commaSep1($.interface_method)),
        optional(","),
        "}",
        optional(";"),
      ),

    enum_declaration: ($) =>
      seq(
        "enum",
        field("name", $.identifier),
        optional(field("type_parameters", $.type_parameter_list)),
        "{",
        optional(commaSep1($.enum_variant)),
        optional(","),
        "}",
        optional(";"),
      ),

    enum_variant: ($) =>
      seq(
        field("name", $.identifier),
        optional(seq(":", field("payload", $.type))),
      ),

    attribute: ($) =>
      seq(
        "#",
        "[",
        field("name", $.identifier),
        optional(
          seq(
            "(",
            optional(
              commaSep1(
                choice(
                  field("string", $.string_literal),
                  field("arg", $.identifier),
                ),
              ),
            ),
            optional(","),
            ")",
          ),
        ),
        "]",
      ),

    function_declaration: ($) =>
      seq(
        repeat(field("attribute", $.attribute)),
        optional("unsafe"),
        "fn",
        // fn Box<T>::name: the names after the type are its parameters'.
        optional(
          seq(
            field("owner", $.identifier),
            optional(field("owner_parameters", $.type_parameter_list)),
            "::",
          ),
        ),
        field("name", $.identifier),
        optional(field("type_parameters", $.type_parameter_list)),
        field("parameters", $.parameter_list),
        optional(seq("->", field("result", $.type))),
        optional(field("return_origins", $.return_origin_clause)),
        optional(field("constraints", $.where_clause)),
        choice(field("body", $.block), ";"),
      ),

    // where T: Shape, T: Sized(8): what the types and values a call gives must satisfy,
    // after the result. Each item names what it checks, then an interface it
    // must implement or a function it must pass, with any more arguments.
    where_clause: ($) => seq("where", commaSep1($.where_item)),
    where_item: ($) =>
      seq(
        field("subject", $.identifier),
        ":",
        field("constraint", choice($.identifier, $.scoped_identifier)),
        optional(field("arguments", $.argument_list)),
      ),

    type_parameter_list: ($) =>
      seq("<", commaSep1($.type_parameter), optional(","), ">"),

    type_parameter: ($) =>
      seq(field("name", $.identifier), optional(seq(":", $.constraint_term))),

    constraint_term: ($) =>
      choice(
        $.interface_type,
        $.union_type,
        $.generic_type,
        $.approx_type,
        $.named_type,
      ),

    parameter_list: ($) =>
      seq("(", optional(commaSep1($.parameter)), optional(","), ")"),

    parameter: ($) => choice($.self_parameter, $.typed_parameter),

    // `self`, `mut self`, `&self` or `&mut self`: of the type the function
    // belongs to, so no type is written.
    self_parameter: ($) => seq(optional("&"), optional($.mut), $.self),

    // `const T: type` takes a type, known when compiling.
    typed_parameter: ($) =>
      choice(
        seq(
          optional($.const),
          optional($.move),
          optional($.mut),
          field("name", $.identifier),
          ":",
          field("type", choice($.type, "type")),
          optional(seq("=", field("default", $.expression))),
        ),
        field("type", $.type),
      ),

    block: ($) => seq("{", repeat($.statement), "}"),

    statement: ($) =>
      choice(
        $.labeled_statement,
        $.type_declaration,
        $.let_statement,
        $.destructure_statement,
        $.const_statement,
        $.for_statement,
        $.defer_statement,
        $.unsafe_statement,
        $.assignment_statement,
        $.expression_statement,
      ),

    labeled_statement: ($) =>
      prec.right(
        seq(field("label", $.identifier), ":", field("statement", $.statement)),
      ),

    let_statement: ($) => seq($.let_clause, ";"),

    let_clause: ($) =>
      seq(
        $.let,
        optional($.mut),
        field("name", $.identifier),
        optional(seq(":", field("type", $.type))),
        optional(seq("=", field("value", $.expression))),
      ),

    // let .{ field, field as pattern, ... } = value;, let [a, _, ...] = value;
    // or let (a, ..., z) = value;
    destructure_statement: ($) =>
      seq(
        $.let,
        field("pattern", choice($.destructure_fields, $.array_pattern, $.tuple_pattern)),
        "=",
        field("value", $.expression),
        ";",
      ),

    destructure_fields: ($) => seq(".", "{", ...fieldPatterns($), "}"),

    // A field bound by its own name, or matched by the pattern after `as`.
    destructure_field: ($) =>
      seq(field("name", $.identifier), optional(seq("as", patternOf($, "pattern")))),

    const_statement: ($) => seq($.const_clause, ";"),

    const_clause: ($) =>
      seq(
        $.const,
        field("name", $.identifier),
        optional(seq(":", field("type", $.type))),
        optional(seq("=", field("value", $.expression))),
      ),

    _block_expression: ($) => choice($.block, $.if_expression, $.match_expression),

    if_expression: ($) =>
      seq(
        "if",
        field("condition", $.expression),
        field("consequence", $.block),
        optional(
          seq("else", field("alternative", choice($.block, $.if_expression))),
        ),
      ),

    match_expression: ($) =>
      seq(
        "match",
        field("value", $.expression),
        "{",
        repeat(choice(seq($.match_arm, ","), alias($._block_arm, $.match_arm))),
        optional($.match_arm),
        "}",
      ),

    // Only the last arm and arms ending in a block can omit the comma.
    match_arm: ($) => matchArm($, choice($.expression, $.assignment_clause)),
    _block_arm: ($) => prec(1, matchArm($, $._block_expression)),

    // A literal value, or `-` a number. A `const`'s name is read as a
    // binding or a path: the compiler tells them apart.
    value_pattern: ($) =>
      choice(
        seq(optional("-"), $.number_literal),
        $.string_literal,
        $.c_string_literal,
        $.char_literal,
        $.byte_literal,
        $.boolean_literal,
      ),

    fallback_pattern: () => "_",

    // A path, `Path::(payload)` or `Path::{ fields }`; what the path names,
    // an enum case, the compiler finds.
    path_pattern: ($) =>
      prec.right(
        -1,
        seq(
          field("path", choice($.identifier, $.scoped_identifier)),
          optional(
            seq(
              "::",
              choice(
                seq("(", ...partPatterns($, "payload"), ")"),
                seq("{", ...fieldPatterns($), "}"),
              ),
            ),
          ),
        ),
      ),

    // `[a, 1, ...]`: a pattern for each element of an array, in order, and
    // a last `...` for the elements left out.
    array_pattern: ($) => seq("[", optional(seq(...partPatterns($, "element"))), "]"),

    // `(a, 1, ...)`: a pattern for each part of a tuple, in order, and a
    // last `...` for the parts left out; one pattern alone only groups.
    tuple_pattern: ($) => seq("(", ...partPatterns($, "part"), ")"),

    // `?pattern` matches an optional that holds a value; `??` is two.
    present_pattern: ($) => seq(choice("?", "??"), patternOf($, "payload")),

    // After `for`, a leading brace starts the loop body.
    for_statement: ($) =>
      prec(
        1,
        seq(
          "for",
          optional(choice($.for_in_clause, field("condition", $.expression))),
          field("body", $.block),
        ),
      ),

    for_in_clause: ($) =>
      seq(
        choice(
          field("value", $.identifier),
          seq(
            field("index", $.identifier),
            ",",
            field("value", $.identifier),
          ),
        ),
        $.in,
        field("iterable", $.expression),
      ),

    defer_statement: ($) =>
      seq(
        "defer",
        field("value", $.expression),
        optional(";"),
      ),
    
    unsafe_statement: ($) => seq("unsafe", field("body", $.block)),

    assignment_statement: ($) => seq($.assignment_clause, optional(";")),

    assignment_clause: ($) =>
      seq(
        field("left", $.expression),
        field("operator", choice("=", "+=", "-=", "*=", "/=", "%=")),
        field("right", $.expression),
      ),

    expression_statement: ($) => seq($.expression, optional(";")),

    expression: ($) =>
      choice(
        $._block_expression,
        $.return_expression,
        $.panic_expression,
        $.break_expression,
        $.continue_expression,
        $.orelse_expression,
        $.catch_expression,
        $.lambda_expression,
        $.range_expression,
        $.is_expression,
        $.binary_expression,
        $.prefix_expression,
        $.postfix_expression,
        $.error_propagate_expression,
        $.spread_expression,
        $.cast_expression,
        $.dereference_expression,
        $.index_expression,
        $.selector_expression,
        $.generic_path,
        $.call_expression,
        $.parenthesized_expression,
        $.tuple_expression,
        $.array_literal,
        $.struct_literal,
        $.path_value,
        // a type where a value could go, for an argument that takes one:
        // `size_of(*Node)`, `size_of([4]i32)`, `size_of(&[]i32)`
        $.owned_pointer_type,
        $.raw_pointer_type,
        $.array_type,
        $.slice_type,
        $.identifier,
        $.self,
        $.scoped_identifier,
        $.number_literal,
        $.invalid_number,
        $.string_literal,
        $.c_string_literal,
        $.char_literal,
        $.byte_literal,
        $.boolean_literal,
        $.none_literal,
      ),

    parenthesized_expression: ($) => seq("(", $.expression, ")"),

    // `(a, b)`, or `(a,)`: a tuple; a `,` after one value makes one of
    // one part.
    tuple_expression: ($) =>
      seq("(", $.expression, ",", optional(seq(commaSep1($.expression), optional(","))), ")"),

    lambda_expression: ($) =>
      seq(
        field("parameters", $.lambda_parameter_list),
        "=>",
        field("body", $.expression),
      ),

    lambda_parameter_list: ($) =>
      seq("(", optional(commaSep1($.lambda_parameter)), optional(","), ")"),

    lambda_parameter: ($) =>
      seq(
        optional($.mut),
        field("name", $.identifier),
        optional(seq(":", field("type", choice($.variadic_type, $.type)))),
      ),

    // `[values]`: its type comes from where it is used, or its first value.
    array_literal: ($) =>
      seq("[", optional(commaSep1($.expression)), optional(","), "]"),

    // `Point::{` with its type, `.{` when its place gives the type.
    struct_literal: ($) =>
      seq(
        choice(
          seq(field("type", choice($.named_type, $.generic_path)), "::"),
          ".",
        ),
        "{",
        optional(commaSep1($.named_field_initializer)),
        optional(","),
        "}",
      ),

    // `Path::(value)`; what the path names, an enum case, the compiler finds.
    path_value: ($) =>
      seq(
        field("path", choice($.identifier, $.scoped_identifier)),
        "::",
        "(",
        field("value", $.expression),
        repeat(seq(",", field("value", $.expression))),
        optional(","),
        ")",
      ),

    named_field_initializer: ($) =>
      seq(field("name", $.identifier), "=", field("value", $.expression)),

    map_entry: ($) =>
      seq(field("key", $.expression), "=>", field("value", $.expression)),

    call_expression: ($) =>
      prec.left(
        PREC.postfix,
        seq(
          field("function", $.expression),
          field("arguments", $.argument_list),
        ),
      ),

    // Max::<i32> in an expression, where `<` after a name compares: type
    // arguments follow `::`.
    generic_path: ($) =>
      seq(
        field("name", choice($.identifier, $.scoped_identifier)),
        "::",
        field("type_arguments", $.type_argument_list),
      ),

    argument_list: ($) =>
      seq("(", optional(commaSep1($.expression)), optional(","), ")"),

    selector_expression: ($) =>
      prec.left(
        PREC.postfix,
        seq(
          field("value", $.expression),
          ".",
          field("field", choice($.identifier, $.tuple_index)),
          // p.With::<f64>(2): a method's type arguments follow `::`.
          optional(seq("::", field("type_arguments", $.type_argument_list))),
        ),
      ),

    index_expression: ($) =>
      prec.left(
        PREC.postfix,
        seq(
          field("value", $.expression),
          "[",
          field("index", $.expression),
          "]",
        ),
      ),

    // `x.*`: two tokens, as the compiler reads it
    dereference_expression: ($) =>
      prec.left(PREC.postfix, seq(field("value", $.expression), ".", "*")),

    error_propagate_expression: ($) =>
      prec.left(PREC.postfix, seq(field("value", $.expression), "!!")),

    spread_expression: ($) =>
      prec.left(PREC.postfix, seq(field("value", $.expression), "...")),

    postfix_expression: ($) =>
      prec.left(
        PREC.postfix,
        seq(
          field("value", $.expression),
          field("operator", choice("++", "--")),
        ),
      ),

    cast_expression: ($) =>
      prec.left(
        PREC.cast,
        seq(field("value", $.expression), "as", field("type", $.type)),
      ),

    prefix_expression: ($) =>
      prec.right(
        PREC.prefix,
        choice(
          seq(
            choice("-", "!", "~", "?", "@", "&", seq("&", $.mut), $.comptime, $.move),
            field("value", $.expression),
          ),
        ),
      ),

    // `return`, `panic`, `break` and `continue` leave where they are
    // written; `return` and `panic` take the longest expression after them.
    return_expression: ($) =>
      prec.right(seq("return", optional(field("value", $.expression)))),

    panic_expression: ($) => prec.right(seq("panic", field("value", $.expression))),

    break_expression: ($) =>
      prec.right(seq("break", optional(field("label", $.identifier)))),

    continue_expression: ($) =>
      prec.right(seq("continue", optional(field("label", $.identifier)))),

    orelse_expression: ($) =>
      prec.right(
        PREC.orelse,
        seq(
          field("value", $.expression),
          "orelse",
          field("fallback", $.expression),
        ),
      ),

    catch_expression: ($) =>
      prec.left(
        PREC.catch,
        seq(
          field("left", $.expression),
          "catch",
          choice(
            field("fallback", $.expression),
            seq(
              "|",
              field("payload", $.identifier),
              "|",
              field("handler", $.block),
            ),
          ),
        ),
      ),

    range_expression: ($) =>
      prec.left(
        PREC.range,
        seq(
          field("start", $.expression),
          field("operator", choice("..", "..=")),
          field("end", $.expression),
          optional(seq(":", field("step", $.expression))),
        ),
      ),

    is_expression: ($) =>
      prec.left(
        PREC.equality,
        seq(
          field("value", $.expression),
          $.is,
          field("case", $.variant_case),
        ),
      ),

    binary_expression: ($) =>
      choice(
        prec.left(
          PREC.pipe,
          seq(field("left", $.expression), "|>", field("right", $.expression)),
        ),
        prec.left(
          PREC.coalesce,
          seq(field("left", $.expression), "??", field("right", $.expression)),
        ),
        prec.left(
          PREC.or,
          seq(field("left", $.expression), "||", field("right", $.expression)),
        ),
        prec.left(
          PREC.and,
          seq(field("left", $.expression), "&&", field("right", $.expression)),
        ),
        prec.left(
          PREC.bit_or,
          seq(field("left", $.expression), "|", field("right", $.expression)),
        ),
        prec.left(
          PREC.bit_xor,
          seq(field("left", $.expression), "^", field("right", $.expression)),
        ),
        prec.left(
          PREC.bit_and,
          seq(field("left", $.expression), "&", field("right", $.expression)),
        ),
        prec.left(
          PREC.equality,
          seq(
            field("left", $.expression),
            choice("==", "!="),
            field("right", $.expression),
          ),
        ),
        prec.left(
          PREC.comparison,
          seq(
            field("left", $.expression),
            choice("<", "<=", ">", ">="),
            field("right", $.expression),
          ),
        ),
        prec.left(
          PREC.shift,
          seq(
            field("left", $.expression),
            choice("<<", ">>"),
            field("right", $.expression),
          ),
        ),
        prec.left(
          PREC.sum,
          seq(
            field("left", $.expression),
            choice("+", "-"),
            field("right", $.expression),
          ),
        ),
        prec.left(
          PREC.product,
          seq(
            field("left", $.expression),
            choice("*", "/", "%"),
            field("right", $.expression),
          ),
        ),
      ),

    type: ($) =>
      choice(
        $.error_union_type,
        $.function_type,
        $.optional_type,
        $.reference_type,
        $.owned_pointer_type,
        $.raw_pointer_type,
        $.str_type,
        $.approx_type,
        $.variadic_type,
        $.slice_type,
        $.array_type,
        $.map_type,
        $.tuple_type,
        $.struct_type,
        $.interface_type,
        $.enum_type,
        $.union_type,
        $.error_type,
        $.generic_type,
        $.named_type,
      ),

    named_type: ($) => choice($.identifier, $.scoped_identifier),
    generic_type: ($) =>
      seq(
        field("name", choice($.identifier, $.scoped_identifier)),
        field("type_arguments", $.type_argument_list),
      ),

    function_type: ($) =>
      prec.right(
        seq(
          "fn",
          "(",
          optional(commaSep1($.function_type_parameter)),
          optional(","),
          ")",
          optional(seq("->", field("result", $.type))),
          optional(field("return_origins", $.return_origin_clause)),
        ),
      ),

    function_type_parameter: ($) =>
      choice(
        seq(
          field("name", $.identifier),
          ":",
          field("type", choice($.variadic_type, $.type)),
        ),
        field("type", choice($.variadic_type, $.type)),
      ),

    return_origin_clause: ($) =>
      seq(
        $.in,
        choice(
          field("source", choice($.identifier, $.self)),
          seq(
            "(",
            commaSep1(field("source", $.identifier)),
            optional(","),
            ")",
          ),
        ),
      ),

    type_argument_list: ($) =>
      seq("<", optional(commaSep1($.type)), optional(","), ">"),

    // `??T` is an optional of an optional, read as one `??` token.
    optional_type: ($) => seq(choice("?", "??"), $.type),
    reference_type: ($) =>
      seq("&", optional($.mut), field("target", $.type)),
    owned_pointer_type: ($) => seq("*", field("target", $.type)),
    // `rawptr`, or `rawptr T`
    raw_pointer_type: ($) =>
      prec.right(seq("rawptr", optional(field("target", $.type)))),
    str_type: () => "str",
    approx_type: ($) => seq("~", $.type),
    variadic_type: ($) => seq("...", $.type),
    // `[]T`, or `[..]T`
    slice_type: ($) => seq("[", optional(".."), "]", field("element", $.type)),
    array_type: ($) =>
      seq("[", field("size", $.array_length), "]", field("element", $.type)),
    array_length: ($) =>
      choice($.number_literal, $.invalid_number, $.identifier, $.scoped_identifier),
    map_type: ($) => seq("map", "[", field("key", $.type), "]", field("value", $.type)),
    tuple_type: ($) => seq("(", commaSep1($.type), optional(","), ")"),
    error_union_type: ($) =>
      prec.right(
        1,
        seq(field("error", $.named_type), "!", field("value", $.type)),
      ),

    struct_type: ($) =>
      seq("struct", "{", optional(commaSep1($.field_declaration)), optional(","), "}"),
    field_declaration: ($) =>
      seq(
        field("name", $.identifier),
        ":",
        field("type", $.type),
      ),

    interface_type: ($) =>
      seq($.iface, "{", optional(commaSep1($.interface_method)), optional(","), "}"),
    interface_method: ($) =>
      prec.right(
        seq(
          "fn",
          field("name", $.identifier),
          optional(field("type_parameters", $.type_parameter_list)),
          field("parameters", $.parameter_list),
          optional(seq("->", field("result", $.type))),
          optional(field("return_origins", $.return_origin_clause)),
        ),
      ),

    enum_type: ($) =>
      seq("enum", "{", optional(commaSep1($.enum_variant)), optional(","), "}"),
    union_type: ($) =>
      seq("union", "{", optional(commaSep1($.type)), optional(","), "}"),
    error_type: ($) =>
      seq("error", "{", optional(commaSep1($.identifier)), optional(","), "}"),

    scoped_identifier: ($) =>
      prec.left(
        seq(
          field(
            "scope",
            choice($.identifier, $.scoped_identifier, $.generic_type, $.generic_path),
          ),
          "::",
          field("name", $.identifier),
        ),
      ),

    variant_case: ($) => field("path", $.scoped_identifier),

    boolean_literal: ($) => choice("true", "false"),
    none_literal: ($) => "none",
    number_literal: ($) =>
      choice(
        token(
          choice(HEX_NUMBER, OCT_NUMBER, BIN_NUMBER, DEC_NUMBER, IMAG_NUMBER, FLOAT_NUMBER),
        ),
        // `1.`, which src/scanner.c reads.
        $._number_ending_in_dot,
      ),
    // Not highlighted as a number: the compiler rejects it.
    invalid_number: ($) => token(ANY_NUMBER),
    string_literal: ($) => token(/"(?:\\.|[^"\\\n])*"/),
    c_string_literal: ($) => token(/c"(?:\\.|[^"\\\n])*"/),
    char_literal: ($) => token(/'(?:\\.|[^'\\\n])+'/),
    byte_literal: ($) => token(/b'(?:\\.|[^'\\\n])+'/),

    identifier: () => /[A-Za-z_][A-Za-z0-9_]*/,
    // A tuple's part after `.`, `t.0`: digits only, so `t.0.1` is two.
    tuple_index: () => /[0-9]+/,
    doc_comment: () => token(prec(1, /\/\/\/[^\n]*/)),
    line_comment: () => token(/\/\/[^\n]*/),
    block_comment: () => token(/\/\*[^*]*\*+([^/*][^*]*\*+)*\//),
  },
});

function matchArm($, body) {
  return seq(patternOf($, "pattern"), "=>", field("body", body));
}

// A pattern, in the field `name`: `none`, `_`, a name to bind, a value,
// `.{ fields }`, `[elements]`, `(parts)`, `?pattern`, or a path pattern: a name alone binds. A
// function, not a hidden rule, so each pattern holding one keeps its
// `binding` field.
function patternOf($, name) {
  return choice(
    field(name, $.none_literal),
    field(name, $.fallback_pattern),
    field("binding", $.identifier),
    field(name, $.value_pattern),
    field(name, $.destructure_fields),
    field(name, $.array_pattern),
    field(name, $.tuple_pattern),
    field(name, $.path_pattern),
    field(name, $.present_pattern),
  );
}

// The items of `[ ]` and `( )` in a pattern: a pattern in the field `name`
// for each part, and one `...`, anywhere, for the parts left out.
function partPatterns($, name) {
  return [commaSep1(choice(patternOf($, name), field("rest", "..."))), optional(",")];
}

// The fields of `.{ a, b as c, ... }` and `Path::{ ... }` in a pattern.
function fieldPatterns($) {
  return [
    optional(commaSep1(choice($.destructure_field, field("rest", "...")))),
    optional(","),
  ];
}

function commaSep1(rule) {
  return seq(rule, repeat(seq(",", rule)));
}
