<?php
declare(strict_types=1);

namespace Gimt\Admin\Cms;

use Gimt\Admin\Common\ContentChange;
use Gimt\Admin\Common\ListQuery;
use Gimt\Admin\Common\MediaPath;
use Gimt\Admin\Common\Write;
use Gimt\Core\ApiException;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Support\HtmlSanitizer;

/** /admin/cms/faqs */
final class FaqController
{
    public function index(Request $request): Response
    {
        return ListQuery::from($request)
            ->search('question', 'answer', 'topic')
            ->filter('topic', $request->query('topic'))
            ->sort(['order' => 'sort_order, id'], 'order')
            ->respond('*', 'faqs', self::shape(...));
    }

    public function store(Request $request): Response
    {
        $row = $this->input($request);
        $id = Write::run($request, 'faq.create', null, "Added the question {$row['question']}", static fn (): int => Db::insert('faqs', $row));
        return $this->saved($id, 201);
    }

    public function update(Request $request, int $id): Response
    {
        $row = $this->input($request->fill(Write::find('faqs', $id, 'question')));
        Write::run($request, 'faq.update', $id, "Changed the question {$row['question']}", static fn (): int => Db::update('faqs', $row, ['id' => $id]));
        return $this->saved($id);
    }

    public function destroy(Request $request, int $id): Response
    {
        $question = Write::find('faqs', $id, 'question')['question'];
        Write::run($request, 'faq.delete', $id, "Deleted the question $question", static fn (): int => Db::delete('faqs', ['id' => $id]));
        ContentChange::published('/help');
        return Response::json(['ok' => true]);
    }

    private function input(Request $request): array
    {
        $input = $request->validate([
            'topic' => 'required|string|max:60',
            'question' => 'required|string|max:255',
            'answer' => 'required|text|max:10000',
            'sort_order' => 'int|default:0',
            'is_active' => 'bool',
        ]);
        $input['answer'] = HtmlSanitizer::clean($input['answer']) ?? throw ApiException::validation(['answer' => 'Write an answer.']);
        MediaPath::checkHtml(['answer' => $input['answer']]);
        return $input;
    }

    private function saved(int $id, int $status = 200): Response
    {
        ContentChange::published('/help');
        return Response::json(self::shape(Write::find('faqs', $id, 'question')), status: $status);
    }

    /** AdminFaq */
    private static function shape(array $row): array
    {
        return ['is_active' => (bool) $row['is_active']] + $row;
    }
}
