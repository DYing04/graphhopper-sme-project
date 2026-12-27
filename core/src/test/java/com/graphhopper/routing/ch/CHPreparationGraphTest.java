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

package com.graphhopper.routing.ch;

import com.carrotsearch.hppc.IntArrayList;
import com.carrotsearch.hppc.predicates.IntPredicate;
import com.carrotsearch.hppc.procedures.IntProcedure;
import com.graphhopper.util.GHUtility;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

/**
 * So far there aren't many tests but the graph should be very easy to test as it has basically no dependencies and
 * if a problem arises it should be easy to write a test here.
 */
class CHPreparationGraphTest {

    @Test
    void basic() {
        // 0->4<-2
        // |
        // 3<-1
        CHPreparationGraph pg = CHPreparationGraph.nodeBased(5, 10);
        double inf = Double.POSITIVE_INFINITY;
        pg.addEdge(0, 4, 3, 10, inf);
        pg.addEdge(4, 2, 0, inf, 5);
        pg.addEdge(0, 3, 1, 6, 6);
        pg.addEdge(1, 3, 2, 9, inf);
        pg.prepareForContraction();

        assertEquals(3, pg.getDegree(0));
        assertEquals(2, pg.getDegree(4));

        pg.addShortcut(3, 4, 1, 3, 1, 3, 16, 2);
        pg.disconnect(0);
        PrepareGraphEdgeIterator iter = pg.createOutEdgeExplorer().setBaseNode(3);
        StringBuilder res = new StringBuilder();
        while (iter.next()) {
            res.append(iter).append(",");
        }
        assertEquals("3-4 16.0,", res.toString());
    }

    @Test
    void disconnectPreservesUpstreamNeighborIterationOrder() {
        int[] neighbors = {673, 242, 95, 867, 729, 399, 0};
        int contractedNode = 868;
        CHPreparationGraph graph = CHPreparationGraph.nodeBased(contractedNode + 1, neighbors.length);
        // Outgoing edges are stored in reverse insertion order.
        for (int edge = neighbors.length - 1; edge >= 0; edge--) {
            graph.addEdge(contractedNode, neighbors[edge], edge, 1, Double.POSITIVE_INFINITY);
        }
        graph.prepareForContraction();

        var disconnected = graph.disconnect(contractedNode);
        IntArrayList iteratorOrder = new IntArrayList();
        for (var neighbor : disconnected) {
            iteratorOrder.add(neighbor.value);
        }

        assertArrayEquals(new int[]{729, 95, 867, 242, 399, 673, 0}, iteratorOrder.toArray());
        int[] arrayOrder = {0, 729, 95, 867, 242, 399, 673};
        assertArrayEquals(arrayOrder, disconnected.toArray());

        IntArrayList callbackOrder = new IntArrayList();
        disconnected.forEach((IntProcedure) callbackOrder::add);
        assertArrayEquals(arrayOrder, callbackOrder.toArray());

        IntArrayList predicateOrder = new IntArrayList();
        disconnected.forEach((IntPredicate) neighbor -> {
            predicateOrder.add(neighbor);
            return neighbor != 95;
        });
        assertArrayEquals(new int[]{0, 729, 95}, predicateOrder.toArray());
    }

    @Test
    void useLargeEdgeId() {
        CHPreparationGraph.OrigGraph.Builder builder = new CHPreparationGraph.OrigGraph.Builder();
        int largeEdgeID = Integer.MAX_VALUE >> 1;
        assertEquals(1_073_741_823, largeEdgeID);
        // 0->1
        builder.addEdge(0, 1, largeEdgeID, true, false);
        CHPreparationGraph.OrigGraph g = builder.build();
        PrepareGraphOrigEdgeIterator iter = g.createOutOrigEdgeExplorer().setBaseNode(0);
        assertTrue(iter.next());
        assertEquals(largeEdgeID, GHUtility.getEdgeFromEdgeKey(iter.getOrigEdgeKeyFirst()));
        iter = g.createInOrigEdgeExplorer().setBaseNode(0);
        assertFalse(iter.next());

        IllegalArgumentException e = assertThrows(IllegalArgumentException.class, () ->
                new CHPreparationGraph.OrigGraph.Builder().addEdge(0, 1, largeEdgeID + 1, true, false)
        );
        assertTrue(e.getMessage().contains("Maximum node or edge key exceeded: -2147483648, max: 2147483647"), e.getMessage());
    }
}
