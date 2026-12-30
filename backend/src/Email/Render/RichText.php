<?php
declare(strict_types=1);

namespace Gimt\Email\Render;

use DOMDocument;
use DOMElement;
use DOMNode;
use DOMText;
use Gimt\Email\Variables;

/**
 * Text written in the editor, as mail HTML with inline styles and as plain text. Only the tags below are written and all
 * text is escaped after the variables are filled in, so neither the design nor a value can add markup.
 */
final class RichText
{
    public function __construct(private readonly Canvas $canvas, private readonly string $size = 'normal', private readonly ?string $color = null, private readonly string $align = 'left')
    {
    }

    public function html(string $html): string
    {
        $output = '';
        foreach ($this->nodes($html) as $node) {
            $output .= $this->block($node);
        }
        // The space after the last paragraph belongs to the block, not to the text.
        return preg_replace('/margin:0 0 12px(?!.*margin:0 0 12px)/s', 'margin:0', $output);
    }

    public function text(string $html): string
    {
        $output = '';
        foreach ($this->nodes($html) as $node) {
            $output .= $this->plain($node) . "\n\n";
        }
        return trim(preg_replace('/\n{3,}/', "\n\n", $output));
    }

    /** @return iterable<DOMNode> top level nodes; paragraphs made only of empty variables are left out */
    private function nodes(string $html): iterable
    {
        if (trim($html) === '') {
            return;
        }
        $document = new DOMDocument();
        $previous = libxml_use_internal_errors(true);
        $document->loadHTML('<?xml encoding="UTF-8"><html><body>' . $html . '</body></html>', LIBXML_NONET);
        libxml_clear_errors();
        libxml_use_internal_errors($previous);
        foreach ($document->getElementsByTagName('body')->item(0)?->childNodes ?? [] as $node) {
            if (trim($node->textContent) !== '' && !Variables::vanishes($node->textContent, $this->canvas->context->variables)) {
                yield $node;
            }
        }
    }

    private function block(DOMNode $node): string
    {
        $tag = $node instanceof DOMElement ? strtolower($node->tagName) : '';
        $content = $this->inline($node);
        return match ($tag) {
            'h2', 'h3', 'h4' => $this->canvas->heading($content, ['h2' => 20, 'h3' => 17, 'h4' => 15][$tag], '6px 0 8px', $this->color, $this->align),
            'ul', 'ol' => $this->list($node, $tag),
            default => $this->canvas->paragraph($content, $this->size, $this->color, '0 0 12px', $this->align),
        };
    }

    private function list(DOMElement $list, string $tag): string
    {
        [$ink, $class] = $this->canvas->ink($this->color, 'text', 'd-text');
        $items = '';
        foreach ($list->childNodes as $item) {
            if ($item instanceof DOMElement) {
                $items .= '<li style="margin:0 0 6px">' . $this->inline($item) . '</li>';
            }
        }
        return "<$tag$class style=\"margin:0 0 12px;padding:0 0 0 22px;font-size:15px;line-height:1.6;color:$ink;text-align:left\">$items</$tag>";
    }

    private function inline(DOMNode $parent): string
    {
        if ($parent instanceof DOMText) {
            return $this->canvas->html($parent->data);
        }
        $html = '';
        foreach ($parent->childNodes as $node) {
            $html .= match (true) {
                $node instanceof DOMText => $this->canvas->html(preg_replace('/\s+/u', ' ', $node->data)),
                !$node instanceof DOMElement => '',
                $node->tagName === 'strong' => '<strong>' . $this->inline($node) . '</strong>',
                $node->tagName === 'em' => '<em>' . $this->inline($node) . '</em>',
                $node->tagName === 'br' => '<br>',
                $node->tagName === 'a' => $this->link($node),
                default => $this->inline($node),
            };
        }
        return $html;
    }

    private function link(DOMElement $node): string
    {
        $url = $this->canvas->link($node->getAttribute('href'));
        $content = $this->inline($node);
        return $url === null ? $content : '<a href="' . Canvas::e($url) . "\"{$this->canvas->classes('d-link')} target=\"_blank\" style=\"color:" . ($this->color ?? $this->canvas->look['link']) . ";text-decoration:underline\">$content</a>";
    }

    private function plain(DOMNode $node): string
    {
        if ($node instanceof DOMText) {
            return $this->canvas->fill(preg_replace('/\s+/u', ' ', $node->data));
        }
        $text = '';
        foreach ($node->childNodes as $child) {
            $text .= $this->plain($child);
        }
        return match ($node instanceof DOMElement ? strtolower($node->tagName) : '') {
            'br' => "\n",
            'li' => '- ' . trim($text) . "\n",
            'a' => $this->plainLink($text, $this->canvas->link($node->getAttribute('href'))),
            default => $text,
        };
    }

    private function plainLink(string $text, ?string $url): string
    {
        return $url === null || $url === trim($text) ? $text : "$text ($url)";
    }
}
