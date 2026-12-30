<?php
declare(strict_types=1);

/**
 * The code has to run on PHP 8.2 and 8.3, but this may be the only PHP at hand and it is newer. So every file is read
 * token by token for syntax that came later, and every call is compared with the functions, classes and methods that
 * came later. What it cannot see: functions that behave differently in an older version, and names put together at run time.
 */

const NEW_FUNCTIONS = [
    // 8.3
    'json_validate', 'mb_str_pad', 'str_increment', 'str_decrement', 'stream_context_set_options', 'posix_sysconf', 'posix_pathconf', 'posix_fpathconf', 'posix_eaccess', 'socket_atmark',
    // 8.4
    'array_all', 'array_any', 'array_find', 'array_find_key', 'mb_trim', 'mb_ltrim', 'mb_rtrim', 'mb_ucfirst', 'mb_lcfirst', 'bcceil', 'bcdivmod', 'bcfloor', 'bcround', 'fpow',
    'request_parse_body', 'http_get_last_response_headers', 'http_clear_last_response_headers', 'grapheme_str_split', 'opcache_jit_blacklist', 'pcntl_waitid', 'pcntl_setns', 'pcntl_getcpu',
    // 8.5
    'array_first', 'array_last', 'get_error_handler', 'get_exception_handler', 'grapheme_levenshtein', 'locale_is_right_to_left', 'curl_multi_get_handles', 'curl_share_init_persistent',
    'opcache_is_script_cached_in_file_cache',
];
const NEW_CLASSES = [
    'Override', 'DateError', 'DateObjectError', 'DateRangeError', 'DateException', 'DateInvalidTimeZoneException', 'DateInvalidOperationException', 'DateMalformedStringException',
    'DateMalformedIntervalStringException', 'DateMalformedPeriodStringException', 'SQLite3Exception', 'Random\IntervalBoundary',
    'Deprecated', 'RoundingMode', 'StreamBucket', 'ReflectionConstant', 'PropertyHookType', 'BcMath\\', 'Dom\\', 'Pdo\\',
    'NoDiscard', 'DelayedTargetValidation', 'CurlSharePersistentHandle', 'IntlListFormatter', 'Uri\\', 'Filter\\',
];
const NEW_METHODS = [
    'getBytesFromString', 'nextFloat', 'getFloat', 'createFromTimestamp', 'getMicrosecond', 'setMicrosecond', 'createFromISO8601String', 'createFromMethodName', 'hasPrototype',
    'getAttributeNames', 'insertAdjacentElement', 'insertAdjacentText', 'toggleAttribute', 'replaceChildren', 'isEqualNode', 'compareDocumentPosition', 'getRootNode',
    'fromStream', 'fromUri', 'toMemory', 'toStream', 'toUri', 'getRawValue', 'setRawValue', 'newLazyGhost', 'newLazyProxy', 'getCurrent',
];
const NEW_CONSTANTS = [
    'PHP_ROUND_CEILING', 'PHP_ROUND_FLOOR', 'PHP_ROUND_TOWARD_ZERO', 'PHP_ROUND_AWAY_FROM_ZERO', 'PHP_BUILD_DATE', 'PHP_BUILD_PROVIDER', 'LIBXML_RECOVER', 'LIBXML_NO_XXE',
    'CURL_HTTP_VERSION_3', 'CURL_HTTP_VERSION_3ONLY', 'CURLOPT_PREREQFUNCTION', 'CURLOPT_TCP_KEEPCNT', 'CURLOPT_DEBUGFUNCTION', 'CURLINFO_QUEUE_TIME_T', '__PROPERTY__',
];
/** What the shop needs beside the parts every PHP has. The same list is in docs/HOSTINGER.md. */
const NEEDED = ['curl', 'dom', 'exif', 'gd', 'iconv', 'mbstring', 'openssl', 'pdo', 'xmlwriter', 'zlib'];
const ALWAYS_THERE = ['core', 'ctype', 'date', 'filter', 'hash', 'json', 'libxml', 'pcre', 'random', 'reflection', 'session', 'spl', 'standard', 'tokenizer'];
/** Off on most shared hosting. */
const OFTEN_DISABLED = ['system', 'exec', 'shell_exec', 'passthru', 'dl', 'symlink', 'link', 'popen', 'proc_open'];

/** @return list<PhpToken> without white space and comments */
function codeTokens(string $code): array
{
    return array_values(array_filter(PhpToken::tokenize($code), static fn (PhpToken $token): bool => !$token->isIgnorable()));
}

/** Position of the bracket that closes the one at $open. */
function closing(array $tokens, int $open): int
{
    for ($depth = 0, $i = $open; isset($tokens[$i]); $i++) {
        $depth += match (true) {
            $tokens[$i]->is(['(', '[', '{', T_CURLY_OPEN, T_DOLLAR_OPEN_CURLY_BRACES, T_ATTRIBUTE]) => 1,
            $tokens[$i]->is([')', ']', '}']) => -1,
            default => 0,
        };
        if ($depth === 0) {
            return $i;
        }
    }
    throw new RuntimeException('Brackets do not close.');
}

/** The tokens from $i up to the first of $ends outside of brackets. @return list<PhpToken> */
function upTo(array $tokens, int $i, array $ends): array
{
    $part = [];
    for (; isset($tokens[$i]) && !$tokens[$i]->is($ends); $i++) {
        $end = $tokens[$i]->is(['(', '[', '{', T_CURLY_OPEN, T_DOLLAR_OPEN_CURLY_BRACES, T_ATTRIBUTE]) ? closing($tokens, $i) : $i;
        array_push($part, ...array_slice($tokens, $i, $end - $i + 1));
        $i = $end;
    }
    return $part;
}

/** @return list<string> "line 12: what" for syntax that PHP 8.2 cannot read */
function newerSyntax(string $code): array
{
    $tokens = codeTokens($code);
    $found = [];
    // "fn", "function" or "strlen(...)", but not "...$list"
    $hasClosure = static fn (array $part): bool => array_filter($part, static fn (PhpToken $token, int $i): bool => $token->is([T_FN, T_FUNCTION]) || ($token->is(T_ELLIPSIS) && ($part[$i + 1] ?? null)?->is(')')), ARRAY_FILTER_USE_BOTH) !== [];
    $is = static fn (int $i, array|int|string $kind): bool => isset($tokens[$i]) && $tokens[$i]->is($kind);
    $follows = ['->', '?->', '::', '[', '(', T_OBJECT_OPERATOR, T_NULLSAFE_OBJECT_OPERATOR, T_DOUBLE_COLON];
    foreach ($tokens as $i => $token) {
        $what = null;
        if (in_array($token->getTokenName(), ['T_PUBLIC_SET', 'T_PROTECTED_SET', 'T_PRIVATE_SET', 'T_PROPERTY_C', 'T_PIPE', 'T_VOID_CAST'], true)) {
            $what = $token->text;
        } elseif ($token->is(T_CONST)) {
            $name = upTo($tokens, $i + 1, ['=', ';', '}', ',']);
            $end = $i + 1 + count($name);
            if ($is($end, '=')) {
                $what = match (true) {
                    count($name) > 1 => 'constant with a type',
                    $hasClosure(upTo($tokens, $end + 1, [';'])) => 'closure in a constant',
                    default => null,
                };
            }
        } elseif ($token->is(T_NEW)) {
            $at = $i + 1;
            while ($is($at, T_ATTRIBUTE)) {
                $at = closing($tokens, $at) + 1;
            }
            if ($is($at, T_READONLY)) {
                $what = 'anonymous readonly class';
            } else {
                if ($is($at, T_CLASS)) {
                    while (!$is($at, '{')) {
                        $at = $is($at, '(') ? closing($tokens, $at) + 1 : $at + 1;
                    }
                } elseif (!$is($at, '(')) {
                    while (!$is($at, ['(', ';', ',', ')', ']'])) {
                        $at++;
                    }
                } elseif ($is($after = closing($tokens, $at) + 1, '(')) {
                    $at = $after;
                }
                if ($is($at, ['(', '{']) && $is(closing($tokens, $at) + 1, $follows)) {
                    $what = 'new without brackets around it';
                }
            }
        } elseif ($token->is(T_DOUBLE_COLON) && $is($i + 1, '{') && !$is(closing($tokens, $i + 1) + 1, '(')) {
            $what = 'constant with a name from a variable';
        } elseif ($token->is(T_STATIC) && $is($i + 1, T_VARIABLE) && $is($i + 2, '=')) {
            $value = upTo($tokens, $i + 3, [',', ';']);
            foreach ($value as $n => $part) {
                if ($part->is([T_VARIABLE, T_NEW]) || ($part->is([T_STRING, T_NAME_QUALIFIED, T_NAME_FULLY_QUALIFIED]) && isset($value[$n + 1]) && $value[$n + 1]->is('('))) {
                    $what = 'static variable that is computed';
                }
            }
        } elseif ($token->is(T_VARIABLE) && $is($i + 1, ord('{'))) { // by number: in a text "{" has another one
            $what = 'property hook';
        } elseif ($token->is([T_PUBLIC, T_PROTECTED, T_PRIVATE, T_VAR, T_READONLY, T_FINAL, T_ABSTRACT])) {
            $part = upTo($tokens, $i + 1, [T_VARIABLE, T_FUNCTION, T_CONST, T_CLASS, ';', '=', ')']);
            $end = $i + 1 + count($part);
            if ($is($end, T_VARIABLE)) {
                $what = match (true) {
                    $token->is([T_FINAL, T_ABSTRACT]) => 'final or abstract property',
                    $is($end + 1, '=') && ($after = $end + 2 + count(upTo($tokens, $end + 2, [';', ',', ')', '{']))) && $is($after, ord('{')) => 'property hook',
                    default => null,
                };
            }
        } elseif ($token->is(T_CLONE) && $is($i + 1, '(')) {
            $inside = array_slice($tokens, $i + 2, closing($tokens, $i + 1) - $i - 2);
            $what = count(upTo($inside, 0, [','])) < count($inside) || $inside[0]->is(T_ELLIPSIS) ? 'clone with values' : null;
        } elseif ($token->is(T_EXIT) && $is($i + 1, '(') && ($is($i + 2, T_ELLIPSIS) || $is($i + 3, ':'))) {
            $what = 'exit as a function';
        }
        if ($what !== null) {
            $found[] = "line $token->line: $what";
        }
    }
    return $found;
}

/**
 * What a file uses of PHP itself.
 *
 * @return array{functions: array<string, int>, classes: array<string, int>, methods: array<string, int>, constants: array<string, int>, declared: list<string>} name => line
 */
function used(string $code): array
{
    $tokens = codeTokens($code);
    $used = ['functions' => [], 'classes' => [], 'methods' => [], 'constants' => [], 'declared' => []];
    foreach ($tokens as $i => $token) {
        [$before, $after] = [$tokens[$i - 1] ?? null, $tokens[$i + 1] ?? null];
        if ($token->is(T_CONSTANT_ENCAPSED_STRING)) {
            $text = trim($token->text, '\'"');
            // A callable written as text; the polyfills ask function_exists() for theirs.
            if (in_array($text, NEW_FUNCTIONS, true) && !($tokens[$i - 2] ?? null)?->is('function_exists')) {
                $used['functions'][$text] = $token->line;
            }
        } elseif ($token->is([T_STRING, T_NAME_QUALIFIED, T_NAME_FULLY_QUALIFIED])) {
            $name = ltrim($token->text, '\\');
            $isMember = $before?->is([T_OBJECT_OPERATOR, T_NULLSAFE_OBJECT_OPERATOR, T_DOUBLE_COLON]) ?? false;
            match (true) {
                $before?->is(T_FUNCTION) || ($before?->text === '&' && $tokens[$i - 2]->is(T_FUNCTION)) => $used['declared'][] = $name,
                $isMember => $after?->is('(') ? $used['methods'][$name] = $token->line : null,
                $after?->is('(') && !$before?->is(T_NEW) => $used['functions'][strtolower($name)] = $token->line,
                default => $used[preg_match('/^[A-Z0-9_]+$/', $name) === 1 ? 'constants' : 'classes'][$name] = $token->line,
            };
        }
    }
    return $used;
}

$root = strtr(dirname(__DIR__), '\\', '/');
$files = [];
foreach (['bin', 'config', 'database', 'public', 'routes', 'src', 'tests'] as $folder) {
    foreach (new RecursiveIteratorIterator(new RecursiveDirectoryIterator("$root/$folder", FilesystemIterator::SKIP_DOTS)) as $file) {
        if ($file->getExtension() === 'php') {
            $path = substr(strtr($file->getPathname(), '\\', '/'), strlen($root) + 1);
            $files[$path] = file_get_contents($file->getPathname());
        }
    }
}

test('the reader knows syntax of PHP 8.3 to 8.5 from older syntax', static function (): void {
    foreach ([
        'class A { const int X = 1; }', 'class A { final public const ?string X = null; }', '$a = new A()->b();', '$a = new A(1, [2])::C;', '$a = new class { }->b();', '$a = new (f())()->b;',
        '$a = new readonly class { };', '$a = A::{$name};', 'function f() { static $a = g(); }', 'function f($b) { static $a = 1, $c; static $d = $b; }', 'class A { public string $a { get => 1; } }',
        "class A { public string \$a = 'x' { get => 1; } }", 'class A { public private(set) int $a; }', 'class A { public function __construct(protected(set) int $a) {} }', 'class A { final public int $a; }',
        '$a = clone($b, ["c" => 1]);', '$a = $b |> trim(...);', 'const A = static fn (): int => 1;', 'class A { const B = strlen(...); }', '$a = exit(...);', 'exit(status: 1);',
    ] as $new) {
        same(1, count(newerSyntax("<?php $new")), $new);
    }
    foreach ([
        'use const A\B; class A { const X = 1, Y = [1, 2]; final protected const Z = self::X; }', '$a = (new A())->b();', '$a = [new A(1), new A()]; f(new A(), 1);', 'throw new A("x");', '$a = (new class(1) extends B { })->c();',
        '$a = A::{$name}();', 'function f() { static $a = [1, self::B], $b = null; static fn () => 1; }', 'class A { private static ?self $a = null; public static $b = [1]; public readonly int $c; }',
        'class A { const X = [1, ...self::Y]; } $a = "{$b}{$c} $d{$e}"; foreach ($a as $b) { } match ($a) { default => 1 };', '$a = clone $b; $a = clone($b); exit(1); exit;', 'abstract class A { abstract protected function b(int $a): void; final public function c($x) { } }',
        '$a = new $b($c); $a = new $b["x"](1); $a = new static;', 'class A { public function __construct(private readonly int $a = 1, protected ?B $b = null) { } }', 'enum A: string { case B = "b"; const C = self::B; }',
    ] as $old) {
        same([], newerSyntax("<?php $old"), $old);
    }
});

test('no syntax newer than PHP 8.2', static function () use ($files): void {
    check(count($files) > 500, 'all files are read');
    $found = array_filter(array_map(newerSyntax(...), $files));
    same([], $found);
});

test('nothing of PHP 8.3 to 8.5 is used without a polyfill', static function () use ($files, $root): void {
    $used = array_map(used(...), $files);
    $declared = array_unique(array_merge(...array_column($used, 'declared')));
    $polyfills = used($files['src/polyfills.php'])['declared'];
    same([], array_values(array_diff($polyfills, NEW_FUNCTIONS)), 'polyfills this test knows');
    $found = [];
    foreach ($used as $path => $names) {
        // The lists above are full of new names.
        if ($path === 'tests/php_version_test.php') {
            continue;
        }
        foreach (array_diff(array_intersect(array_keys($names['functions']), NEW_FUNCTIONS), $polyfills) as $name) {
            $found[] = "$path:{$names['functions'][$name]} $name()";
        }
        foreach (array_diff(array_intersect(array_keys($names['methods']), NEW_METHODS), $declared) as $name) {
            $found[] = "$path:{$names['methods'][$name]} ->$name()";
        }
        foreach (array_intersect(array_keys($names['constants']), NEW_CONSTANTS) as $name) {
            $found[] = "$path:{$names['constants'][$name]} $name";
        }
        foreach ($names['classes'] as $name => $line) {
            foreach (NEW_CLASSES as $new) {
                if ($name === $new || (str_ends_with($new, '\\') && str_starts_with($name, $new))) {
                    $found[] = "$path:$line $name";
                }
            }
        }
    }
    same([], $found);
    // A typing error in the list would hide a function. Extensions that are not loaded here cannot be asked.
    $unknown = array_filter(NEW_FUNCTIONS, static fn (string $name): bool => !function_exists($name) && !preg_match('/^(posix|socket|pcntl|grapheme|locale|bc|opcache)/', $name));
    PHP_VERSION_ID < 80500 || same([], array_values($unknown));
});

test('only extensions a host has, and nothing that hosts switch off', static function () use ($files): void {
    $needed = [];
    foreach ($files as $path => $code) {
        if (str_starts_with($path, 'tests/')) {
            continue;
        }
        $used = used($code);
        foreach ($used['functions'] as $name => $line) {
            if (function_exists($name) && ($extension = (new ReflectionFunction($name))->getExtensionName()) !== false && $name !== 'idn_to_ascii') { // asked for with function_exists()
                $needed[strtolower($extension)] = "$path:$line $name()";
            }
        }
        foreach ($used['classes'] as $name => $line) {
            if (class_exists($name, false) && ($extension = (new ReflectionClass($name))->getExtensionName()) !== false) {
                $needed[strtolower($extension)] = "$path:$line $name";
            }
        }
        $off = array_intersect(array_keys($used['functions']), OFTEN_DISABLED);
        same($path === 'src/Console/Console.php' ? ['shell_exec'] : [], array_values($off), $path);
    }
    $needed = array_diff_key($needed, array_flip(ALWAYS_THERE));
    ksort($needed);
    same(NEEDED, array_keys($needed), json_encode($needed, JSON_UNESCAPED_SLASHES));
});

test('the polyfills do what PHP does', static function () use ($files): void {
    // Under another name, so that they can stand beside the real ones.
    eval(str_replace(['<?php', 'declare(strict_types=1);', "function_exists('"], ['', 'namespace OldPhp;', "function_exists('OldPhp\\"], $files['src/polyfills.php']));
    $isBig = static fn (mixed $value, mixed $key): bool => $value > 2 && $key !== 'skip';
    foreach ([[], [1, 2], ['a' => 1, 'skip' => 9, 'b' => 3, 'c' => 4], [5 => 3, 6 => 4], ['skip' => 5]] as $list) {
        foreach (['array_find', 'array_find_key', 'array_any', 'array_all'] as $name) {
            same($name($list, $isBig), ('OldPhp\\' . $name)($list, $isBig), $name . json_encode($list));
        }
        same(array_last($list), OldPhp\array_last($list), 'array_last');
    }
});
