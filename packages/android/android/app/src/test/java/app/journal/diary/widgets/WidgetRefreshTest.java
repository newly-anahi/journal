package app.journal.diary.widgets;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import org.junit.Test;

public class WidgetRefreshTest {

    @Test
    public void askingForADrawNeverWaitsForOneAndTheLastAskedDrawsLast() throws InterruptedException {
        CountDownLatch stuck = new CountDownLatch(1);
        CountDownLatch done = new CountDownLatch(2);
        List<String> drawn = Collections.synchronizedList(new ArrayList<>());

        // A draw held up by the calendar, then Lock's.
        WidgetRefresh.queue(() -> {
            try {
                stuck.await();
            } catch (InterruptedException e) {
                return;
            }
            drawn.add("names");
            done.countDown();
        });
        WidgetRefresh.queue(() -> {
            drawn.add("locked");
            done.countDown();
        });

        // Long enough for the second to overtake, were it able.
        Thread.sleep(200);
        assertTrue(drawn.isEmpty());
        stuck.countDown();
        assertTrue(done.await(5, TimeUnit.SECONDS));
        assertEquals(Arrays.asList("names", "locked"), drawn);
    }
}
