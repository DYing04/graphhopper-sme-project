/*
 *  Licensed to GraphHopper GmbH under one or more contributor
 *  license agreements. See the NOTICE file distributed with this work for
 *  additional information regarding copyright ownership.
 *
 *  GraphHopper GmbH licenses this file to you under the Apache License,
 *  Version 2.0 (the "License"); you may not use this file except in
 *  compliance with the License. You may obtain a copy of the License at
 *
 *       http://www.apache.org/licenses/LICENSE-2.0
 *
 *  Unless required by applicable law or agreed to in writing, software
 *  distributed under the License is distributed on an "AS IS" BASIS,
 *  WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 *  See the License for the specific language governing permissions and
 *  limitations under the License.
 */
package com.graphhopper.coll;

import com.carrotsearch.hppc.AbstractIterator;
import com.carrotsearch.hppc.BitMixer;
import com.carrotsearch.hppc.IntObjectHashMap;
import com.carrotsearch.hppc.cursors.IntObjectCursor;
import com.carrotsearch.hppc.predicates.IntObjectPredicate;
import com.carrotsearch.hppc.procedures.IntObjectProcedure;

import java.util.Iterator;

/**
 * Preserves the HPPC 0.8.1 constant-mixer hash layout, entry iteration and entry callbacks
 * for callers that assign graph IDs or choose paths. Storage and lookup use HPPC 0.13.0.
 */
public final class BaselineOrderIntObjectHashMap<T> extends IntObjectHashMap<T> {
    private final long seed;
    private int keyMixer;

    public BaselineOrderIntObjectHashMap(int capacity) {
        this(capacity, 0.75, 123321123321123312L);
    }

    public BaselineOrderIntObjectHashMap(int capacity, double loadFactor, long seed) {
        super(capacity, loadFactor);
        this.seed = seed;
        // The superclass allocates an empty table before this constructor sets the seed.
        keyMixer = createKeyMixer(mask + 1);
    }

    @Override
    protected void allocateBuffers(int arraySize) {
        super.allocateBuffers(arraySize);
        keyMixer = createKeyMixer(arraySize);
    }

    private int createKeyMixer(int arraySize) {
        return (int) BitMixer.mix64(arraySize ^ seed);
    }

    @Override
    protected int hashKey(int key) {
        return BitMixer.mix32(key ^ keyMixer);
    }

    @Override
    public Iterator<IntObjectCursor<T>> iterator() {
        return new EntryIterator();
    }

    @Override
    public <P extends IntObjectProcedure<? super T>> P forEach(P procedure) {
        if (hasEmptyKey)
            procedure.apply(0, indexGet(mask + 1));
        for (int slot = 0; slot <= mask; slot++) {
            if (keys[slot] != 0)
                procedure.apply(keys[slot], indexGet(slot));
        }
        return procedure;
    }

    @Override
    public <P extends IntObjectPredicate<? super T>> P forEach(P predicate) {
        // The old callback traversal handled the zero key first, unlike its iterator.
        if (hasEmptyKey && !predicate.apply(0, indexGet(mask + 1)))
            return predicate;
        for (int slot = 0; slot <= mask; slot++) {
            if (keys[slot] != 0 && !predicate.apply(keys[slot], indexGet(slot)))
                break;
        }
        return predicate;
    }

    private final class EntryIterator extends AbstractIterator<IntObjectCursor<T>> {
        private final IntObjectCursor<T> cursor = new IntObjectCursor<>();
        private int nextSlot;

        @Override
        protected IntObjectCursor<T> fetch() {
            while (nextSlot <= mask && keys[nextSlot] == 0)
                nextSlot++;
            if (nextSlot > mask && (!hasEmptyKey || nextSlot != mask + 1))
                return done();
            cursor.index = nextSlot;
            cursor.key = keys[nextSlot];
            cursor.value = indexGet(nextSlot++);
            return cursor;
        }
    }
}
