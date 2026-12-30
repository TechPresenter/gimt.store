<?php
declare(strict_types=1);

namespace Gimt\Admin\Customers;

use Gimt\Admin\Common\ListQuery;
use Gimt\Admin\Common\Write;
use Gimt\Core\Db;
use Gimt\Core\Request;
use Gimt\Core\Response;
use Gimt\Support\Format;

/** /admin/messages: what visitors sent through the contact form. */
final class MessageController
{
    private const STATUSES = ['new', 'replied', 'closed'];

    public function index(Request $request): Response
    {
        return ListQuery::from($request)
            ->search('name', 'email', 'subject', 'message', 'order_number')
            ->filter('status', $request->enum('status', self::STATUSES))
            ->sort(['newest' => 'id DESC'], 'newest')
            ->respond('*', 'contact_messages', self::shape(...));
    }

    public function update(Request $request, int $id): Response
    {
        $message = Write::find('contact_messages', $id, 'message');
        $changes = $request->validate(['status' => 'required|in:' . implode(',', self::STATUSES), 'admin_note' => 'text|max:5000'], partial: true);
        Write::run($request, 'message.update', $id, "Changed the message from {$message['name']}", static fn (): int => Db::update('contact_messages', $changes, ['id' => $id]));
        return Response::json(self::shape($changes + $message));
    }

    /** ContactMessage */
    private static function shape(array $row): array
    {
        return [
            'id' => $row['id'],
            'name' => $row['name'],
            'email' => $row['email'],
            'phone' => $row['phone'],
            'subject' => $row['subject'],
            'message' => $row['message'],
            'order_number' => $row['order_number'],
            'status' => $row['status'],
            'admin_note' => $row['admin_note'],
            'created_at' => Format::iso($row['created_at']),
        ];
    }
}
