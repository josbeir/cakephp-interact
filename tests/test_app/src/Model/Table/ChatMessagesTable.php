<?php
declare(strict_types=1);

namespace TestApp\Model\Table;

use Cake\ORM\Entity;
use Cake\ORM\Query\SelectQuery;
use Cake\ORM\Table;
use Cake\Validation\Validator;

use function Cake\Database\Expression\in;
use function Cake\Database\Expression\isNull;

/**
 * Stores the demo's shared conversation and bounds the history shown to visitors.
 *
 * Messages are application data, independent of the hub's transient delivery history.
 * Public messages are shared; private messages are scoped to a freshly authorized recipient.
 */
class ChatMessagesTable extends Table
{
    /**
     * Use ordinary CakePHP entities for validation and persistence.
     */
    public function initialize(array $config): void
    {
        parent::initialize($config);
        $this->setEntityClass(Entity::class);
    }

    /**
     * Select the latest messages in reading order without loading the entire conversation.
     *
     * @param \Cake\ORM\Query\SelectQuery<\Cake\ORM\Entity> $query
     *
     * @return \Cake\ORM\Query\SelectQuery<\Cake\ORM\Entity>
     */
    public function findRecent(SelectQuery $query, string $recipient): SelectQuery
    {
        $latest = $this->find('visibleTo', recipient: $recipient)->select(['id'])->orderByDesc('id')->limit(50);

        return $query->where(['ChatMessages.id' => in($latest)])->orderByAsc('ChatMessages.id');
    }

    /**
     * Scope public and private history before limiting, counting, or rendering it.
     *
     * @param \Cake\ORM\Query\SelectQuery<\Cake\ORM\Entity> $query
     *
     * @return \Cake\ORM\Query\SelectQuery<\Cake\ORM\Entity>
     */
    public function findVisibleTo(SelectQuery $query, string $recipient): SelectQuery
    {
        return $query->where([
            'OR' => [
                ['ChatMessages.recipient' => isNull()],
                ['ChatMessages.recipient' => $recipient],
            ],
        ]);
    }

    /**
     * Keep blank messages and oversized drafts out of persistent history.
     */
    public function validationDefault(Validator $validator): Validator
    {
        return $validator->scalar('name')
            ->requirePresence('name', 'create')
            ->notEmptyString('name', 'Choose a display name.')
            ->maxLength('name', 40)
            ->scalar('message')
            ->requirePresence('message', 'create')
            ->notEmptyString('message', 'Write a message first.')
            ->maxLength('message', 500);
    }
}
