<?php
declare(strict_types=1);

namespace Gimt\Support\Design;

/**
 * Reads the CSS an owner writes in the panel. Two kinds of findings, as in Document: what could load from other sites, run
 * code or leave the <style> element is never stored, while a bracket that is still open is normal in a draft.
 */
final class Css
{
    public const MAX_BYTES = 50_000;

    /** Outside of comments, texts and url(): pattern => what to tell the owner. */
    private const REFUSED = [
        '~@import~' => '@import loads a style sheet from another place. Paste its rules here instead.',
        '~@(charset|namespace)~' => 'This rule is not possible here. Remove it.',
        '~(?<![\w-])expression\s*\(~' => '"expression" runs code in old browsers. Remove it.',
        '~(java|vb)script\s*:~' => 'Scripts are not possible in CSS. Remove it.',
        '~(?<![\w-])(-ms-)?behaviou?r\s*:|-moz-binding~' => 'This setting runs code in old browsers. Remove it.',
        '~\\\\[\da-z]~' => 'Write names in plain letters, without a \ in front of a letter or number.',
    ];
    private const PLACES = '~^(/(media|images|fonts)/(?!.*\.\.)[\w./%-]+(\?[\w.=&%-]*)?|#[\w-]+|data:image/(png|gif|jpeg|webp|avif|svg\+xml)[;,].*)$~is';
    /** Functions that take an address as a plain text; the end of what was read so far. */
    private const IN_IMAGES = '~(?<![\w-])(-webkit-)?(image-set|image|src)\((?:[^()]++|\([^()]*+\))*+$~';
    private const PAIRS = ['}' => '{', ')' => '(', ']' => '['];

    /** The text without comments, texts and addresses, which are blanks here: positions stay the same. */
    private string $bare = '';
    /** @var list<array{int, string}> position and message, in the order they were found */
    private array $dangers = [];
    /** @var list<array{int, string}> */
    private array $flaws = [];

    private function __construct(private readonly string $css)
    {
        $this->read();
        $this->findDangers();
        $this->findFlaws();
    }

    /**
     * Messages begin with the line: "Line 12: …".
     *
     * @return array{error: string|null, problem: string|null}
     */
    public static function check(string $css): array
    {
        $found = new self($css);
        return ['error' => $found->first($found->dangers), 'problem' => $found->first($found->flaws)];
    }

    /** The same line ends everywhere, no control characters. */
    public static function tidy(string $css): string
    {
        return trim(preg_replace(['/\r\n?|\f/', '/[\x00-\x08\x0B-\x1F\x7F]/'], ["\n", ''], $css), "\n");
    }

    private function first(array $found): ?string
    {
        usort($found, static fn (array $a, array $b): int => $a[0] <=> $b[0]);
        return $found === [] ? null : 'Line ' . (substr_count($this->css, "\n", 0, $found[0][0]) + 1) . ": {$found[0][1]}";
    }

    private function read(): void
    {
        $length = strlen($this->css);
        for ($at = 0; $at < $length;) {
            if (preg_match('~\G/\*~', $this->css, offset: $at)) {
                $end = strpos($this->css, '*/', $at + 2);
                if ($end === false) {
                    $this->flaws[] = [$at, 'This comment has no end. Close it with */'];
                }
                $at = $this->blank($at, $end === false ? $length : $end + 2);
            } elseif (preg_match('~\Gurl\(\s*~i', $this->css, $open, 0, $at) && !preg_match('~[\w-]~', substr($this->bare, -1))) {
                $at = $this->address($at, $at + strlen($open[0]));
            } elseif ($this->css[$at] === '"' || $this->css[$at] === "'") {
                [$end, $text] = $this->text($at);
                if (preg_match('~^\s*//|://~', $text) || ($this->isInImages() && !preg_match(self::PLACES, $text))) {
                    $this->dangers[] = [$at, 'Addresses of other sites are not possible. Upload the picture to the media library and use its address.'];
                }
                $at = $this->blank($at, $end);
            } elseif ($this->css[$at] === '\\') {
                // "\:" in a class name; the character after it opens and closes nothing.
                $this->bare .= '\\' . (ctype_alnum($this->css[$at + 1] ?? ' ') ? strtolower($this->css[$at + 1]) : ' ');
                $at += 2;
            } else {
                $this->bare .= strtolower($this->css[$at++]);
            }
        }
        $this->bare = substr($this->bare, 0, $length);
    }

    private function isInImages(): bool
    {
        $declaration = max(array_map(fn (string $end): int => (int) strrpos($this->bare, $end), ['{', '}', ';']));
        return preg_match(self::IN_IMAGES, $this->bare, offset: $declaration) === 1;
    }

    /** Leaves blanks in place of a part and returns where it ends. */
    private function blank(int $from, int $to): int
    {
        $this->bare .= preg_replace('/[^\n]/', ' ', substr($this->css, $from, $to - $from));
        return $to;
    }

    /** A quoted text ends at its quotation mark or, broken, at the end of the line. @return array{int, string} its end and its content with "\2f" written out */
    private function text(int $at): array
    {
        $quote = $this->css[$at];
        preg_match('~\G(?:[^\\\\\n' . $quote . ']++|\\\\.)*+~s', $this->css, $found, 0, $at + 1);
        $end = $at + 1 + strlen($found[0]);
        $text = preg_replace_callback('~\\\\([\da-f]{1,6})\s?~i', static fn (array $m): string => mb_chr(max(32, min(0xD7FF, hexdec($m[1]))), 'UTF-8') ?: '', $found[0]);
        // A line may be broken with a \ at its end; browsers leave out both.
        $text = str_replace(["\\\n", '\\'], '', $text);
        if (($this->css[$end] ?? '') !== $quote) {
            $this->flaws[] = [$at, 'This text has no end. Close it with ' . $quote];
            return [$end, $text];
        }
        return [$end + 1, $text];
    }

    private function address(int $from, int $at): int
    {
        if (in_array($this->css[$at] ?? '', ['"', "'"], true)) {
            [$end, $url] = $this->text($at);
            $close = preg_match('~\G\s*\)~', $this->css, $found, 0, $end) ? $end + strlen($found[0]) : null;
        } else {
            $stop = strpos($this->css, ')', $at);
            $url = trim(substr($this->css, $at, ($stop === false ? strlen($this->css) : $stop) - $at));
            $close = $stop === false ? null : $stop + 1;
            // Without quotation marks a browser ends the address at any of these.
            $url = preg_match('~[\s"\'(\\\\]~', $url) ? 'x' : $url;
        }
        if ($close === null) {
            $this->flaws[] = [$from, 'This url( has no end. Close it with )'];
        }
        if (!preg_match(self::PLACES, $url)) {
            $this->dangers[] = [$from, 'Use a picture of your media library: its address starts with /media/. Other sites are not possible.'];
        }
        return $this->blank($from, $close ?? strlen($this->css));
    }

    private function findDangers(): void
    {
        if (preg_match('~</\s*style~i', $this->css, $found, PREG_OFFSET_CAPTURE)) {
            $this->dangers[] = [$found[0][1], 'Write only CSS here, without <style> and </style>.'];
        }
        foreach (self::REFUSED as $pattern => $reason) {
            if (preg_match($pattern, $this->bare, $found, PREG_OFFSET_CAPTURE)) {
                $this->dangers[] = [$found[0][1], $reason];
            }
        }
    }

    private function findFlaws(): void
    {
        $open = [];
        preg_match_all('~[{}()\[\]]~', $this->bare, $brackets, PREG_OFFSET_CAPTURE);
        foreach ($brackets[0] as [$bracket, $at]) {
            if (!isset(self::PAIRS[$bracket])) {
                $open[] = [$bracket, $at];
            } elseif ((end($open)[0] ?? null) === self::PAIRS[$bracket]) {
                array_pop($open);
            } else {
                $this->flaws[] = $open === [] ? [$at, "There is no " . self::PAIRS[$bracket] . " for this $bracket"] : [end($open)[1], 'This ' . end($open)[0] . ' is never closed.'];
                return;
            }
        }
        if ($open !== []) {
            $this->flaws[] = [end($open)[1], 'This ' . end($open)[0] . ' is never closed.'];
            return;
        }
        // What is left after the last rule: "color: red" without a name and brackets around it.
        $rest = strrpos($this->bare, '}');
        $tail = substr($this->bare, $rest === false ? 0 : $rest + 1);
        if (trim(preg_replace('~@[^;{}]*;~', '', $tail)) !== '') {
            $this->flaws[] = [strlen($this->bare) - strlen(ltrim($tail)), 'This is not a complete rule. Rules look like this: .price { color: green; }'];
        }
    }
}
