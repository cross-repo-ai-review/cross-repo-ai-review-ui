import { useToast } from '../../components/toast';
import { useScanRepo } from './use-repos';

/**
 * Queues a scan of a repo's tracked branch and says what happened in a toast. When the hub did not
 * queue it because that commit was already scanned, the toast offers to scan it again anyway.
 */
export function useScanNow() {
  const scan = useScanRepo();
  const toast = useToast();
  const scanNow = async (repoId: string, force = false): Promise<void> => {
    const outcome = await scan(repoId, force);
    if (!outcome.ok) toast.error(outcome.message);
    else if (outcome.queued)
      toast.success(`Scan of ${repoId} queued. The state in the table updates when it runs.`);
    else if (outcome.status === 'running')
      toast.info(`A scan of this commit of ${repoId} is already running.`);
    else if (outcome.status === 'queued')
      toast.info(`A scan of this commit of ${repoId} is already waiting.`);
    else
      toast.info(
        outcome.status === 'dead'
          ? `The scan of this commit of ${repoId} failed before and was not run again.`
          : `This commit of ${repoId} was already scanned and was not scanned again.`,
        { label: 'Scan it again anyway', onClick: () => void scanNow(repoId, true) },
      );
  };
  return scanNow;
}
