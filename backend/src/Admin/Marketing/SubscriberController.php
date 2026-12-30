<?php
declare(strict_types=1);

namespace Gimt\Admin\Marketing;

use Gimt\Admin\Common\ListQuery;
use Gimt\Admin\Common\Write;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Support\Format;

/** /admin/subscribers */
final class SubscriberController
{
    public function index(Request $request): Response
    {
        $list = ListQuery::from($request)
            ->search('email', 'name', 'source')
            ->filter('status', $request->enum('status', ['subscribed', 'unsubscribed']))
            ->sort(['newest' => 'id DESC', 'email' => 'email'], 'newest');
        if ($request->query('format') === 'csv') {
            return $list->csv('subscribers.csv', ['E-mail', 'Name', 'Status', 'Source', 'Joined'], '*', 'newsletter_subscribers', static fn (array $row): array => [$row['email'], $row['name'], $row['status'], $row['source'], $row['created_at']]);
        }
        return $list->respond('*', 'newsletter_subscribers', self::shape(...));
    }

    public function destroy(Request $request, int $id): Response
    {
        Write::find('newsletter_subscribers', $id, 'subscriber');
        Write::run($request, 'subscriber.delete', $id, 'Removed a newsletter subscriber', static fn (): int => Db::delete('newsletter_subscribers', ['id' => $id]));
        return Response::json(['ok' => true]);
    }

    /** Subscriber */
    private static function shape(array $row): array
    {
        return ['id' => $row['id'], 'email' => $row['email'], 'name' => $row['name'], 'status' => $row['status'], 'source' => $row['source'], 'created_at' => Format::iso($row['created_at'])];
    }
}
