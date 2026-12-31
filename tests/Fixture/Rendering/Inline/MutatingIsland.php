<?php
declare(strict_types=1);

namespace Interact\Test\Fixture\Rendering\Inline;

use Interact\Attribute\Prop;
use Interact\Attribute\State;
use Interact\Attribute\Upload;
use Interact\Island;
use Interact\View\Helper\ServerHelper;
use Psr\Http\Message\UploadedFileInterface;

/**
 * Attempts to invalidate data exported before rendering by editing one channel at a time.
 */
class MutatingIsland extends Island
{
    #[Prop]
    public string $channel;

    #[State]
    public int $count = 0;

    #[Upload]
    public ?UploadedFileInterface $file = null;

    /**
     * Mutate an already exported field before returning inconsistent HTML.
     */
    public function render(ServerHelper $server): string
    {
        match ($this->channel) {
            'prop' => $this->channel = 'changed',
            'state' => $this->count++,
            'upload' => $this->file = null,
            'errors' => $this->setErrors(['name' => ['Required']]),
            default => $this->dispatch('changed'),
        };

        return 'Inconsistent';
    }
}
