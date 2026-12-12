// Limit-Order Book & Single-Price Call Auction Matching Engine
// Enforces integer-paise cash accounting, share reservation, strict order validation,
// zero trade execution during active halts, and exact cash/share conservation.

export class OrderBook {
  constructor(simulationId) {
    this.simulationId = simulationId;
    this.openBids = []; // sorted descending by limitPricePaise, then ascending seq
    this.openAsks = []; // sorted ascending by limitPricePaise, then ascending seq
    this.allOrders = [];
    this.allTrades = [];
    this.seqCounter = 0;
    this.tradeCounter = 0;
  }

  getReservedCashPaise(traderId) {
    let sum = 0;
    for (const bid of this.openBids) {
      if (bid.traderId === traderId && bid.remainingQty > 0) {
        sum += bid.remainingQty * bid.limitPricePaise;
      }
    }
    return sum;
  }

  getReservedShares(traderId) {
    let sum = 0;
    for (const ask of this.openAsks) {
      if (ask.traderId === traderId && ask.remainingQty > 0) {
        sum += ask.remainingQty;
      }
    }
    return sum;
  }

  getAvailableCashPaise(trader) {
    return trader.cashPaise - this.getReservedCashPaise(trader.traderId);
  }

  getAvailableShares(trader) {
    return trader.shares - this.getReservedShares(trader.traderId);
  }

  cancelTraderOrders(traderId, reason = 'trader_cancel') {
    let cancelledCount = 0;
    const keepBids = [];
    for (const bid of this.openBids) {
      if (bid.traderId === traderId) {
        bid.status = 'CANCELLED';
        bid.rejectionReason = reason;
        bid.remainingQty = 0;
        cancelledCount += 1;
      } else {
        keepBids.push(bid);
      }
    }
    this.openBids = keepBids;

    const keepAsks = [];
    for (const ask of this.openAsks) {
      if (ask.traderId === traderId) {
        ask.status = 'CANCELLED';
        ask.rejectionReason = reason;
        ask.remainingQty = 0;
        cancelledCount += 1;
      } else {
        keepAsks.push(ask);
      }
    }
    this.openAsks = keepAsks;
    return cancelledCount;
  }

  cancelAllOpenOrders(reason = 'regulatory_halt') {
    const count = this.openBids.length + this.openAsks.length;
    for (const bid of this.openBids) {
      bid.status = 'CANCELLED';
      bid.rejectionReason = reason;
      bid.remainingQty = 0;
    }
    for (const ask of this.openAsks) {
      ask.status = 'CANCELLED';
      ask.rejectionReason = reason;
      ask.remainingQty = 0;
    }
    this.openBids = [];
    this.openAsks = [];
    return count;
  }

  submitOrder({ tick, trader, side, quantity, limitPrice, phase = 'continuous' }) {
    this.seqCounter += 1;
    const orderId = `${this.simulationId}-ORD-${String(this.seqCounter).padStart(4, '0')}`;

    // Validate side
    if (side !== 'BUY' && side !== 'SELL') {
      const rejected = this._createRejectedRecord(
        orderId,
        tick,
        trader?.traderId || 'UNKNOWN',
        'BUY',
        quantity,
        limitPrice,
        'INVALID_SIDE',
        phase
      );
      return { accepted: false, reason: 'INVALID_SIDE', order: rejected };
    }

    // Validate quantity
    if (!Number.isInteger(quantity) || quantity <= 0 || quantity > 10000) {
      const rejected = this._createRejectedRecord(
        orderId,
        tick,
        trader.traderId,
        side,
        Number(quantity) || 0,
        Number(limitPrice) || 0,
        'INVALID_QUANTITY',
        phase
      );
      return { accepted: false, reason: 'INVALID_QUANTITY', order: rejected };
    }

    // Validate price
    if (!Number.isFinite(limitPrice) || limitPrice <= 0.5 || limitPrice > 100000) {
      const rejected = this._createRejectedRecord(
        orderId,
        tick,
        trader.traderId,
        side,
        quantity,
        Number(limitPrice) || 0,
        'INVALID_PRICE',
        phase
      );
      return { accepted: false, reason: 'INVALID_PRICE', order: rejected };
    }

    const limitPricePaise = Math.round(limitPrice * 100);
    const normalizedLimitPrice = limitPricePaise / 100;

    if (side === 'BUY') {
      const availablePaise = this.getAvailableCashPaise(trader);
      const requiredPaise = quantity * limitPricePaise;
      if (requiredPaise > availablePaise) {
        const rejected = this._createRejectedRecord(
          orderId,
          tick,
          trader.traderId,
          side,
          quantity,
          normalizedLimitPrice,
          'INSUFFICIENT_CASH',
          phase
        );
        return { accepted: false, reason: 'INSUFFICIENT_CASH', order: rejected };
      }
    } else {
      const availableShares = this.getAvailableShares(trader);
      if (quantity > availableShares) {
        const rejected = this._createRejectedRecord(
          orderId,
          tick,
          trader.traderId,
          side,
          quantity,
          normalizedLimitPrice,
          'INSUFFICIENT_SHARES',
          phase
        );
        return { accepted: false, reason: 'INSUFFICIENT_SHARES', order: rejected };
      }
    }

    const order = {
      orderId,
      simulationId: this.simulationId,
      seq: this.seqCounter,
      tick,
      traderId: trader.traderId,
      side,
      quantity,
      remainingQty: quantity,
      limitPrice: normalizedLimitPrice,
      limitPricePaise,
      status: 'OPEN',
      rejectionReason: null,
      phase
    };

    this.allOrders.push(order);
    if (side === 'BUY') {
      this.openBids.push(order);
    } else {
      this.openAsks.push(order);
    }

    return { accepted: true, reason: null, order };
  }

  _createRejectedRecord(orderId, tick, traderId, side, quantity, limitPrice, reason, phase) {
    const rec = {
      orderId,
      simulationId: this.simulationId,
      seq: this.seqCounter,
      tick,
      traderId,
      side,
      quantity: Math.max(0, Math.floor(Number(quantity) || 0)),
      remainingQty: 0,
      limitPrice: Math.max(0, Number(limitPrice) || 0),
      limitPricePaise: Math.max(0, Math.round((Number(limitPrice) || 0) * 100)),
      status: 'REJECTED',
      rejectionReason: reason,
      phase
    };
    this.allOrders.push(rec);
    return rec;
  }

  _sortBook() {
    this.openBids = this.openBids
      .filter((b) => b.remainingQty > 0 && (b.status === 'OPEN' || b.status === 'PARTIAL'))
      .sort((a, b) => b.limitPricePaise - a.limitPricePaise || a.seq - b.seq);

    this.openAsks = this.openAsks
      .filter((a) => a.remainingQty > 0 && (a.status === 'OPEN' || a.status === 'PARTIAL'))
      .sort((a, b) => a.limitPricePaise - b.limitPricePaise || a.seq - b.seq);
  }

  matchContinuous({ tick, tradersById, haltActive }) {
    if (haltActive) {
      return { trades: [], lastTradePricePaise: null, volume: 0 };
    }

    this._sortBook();
    const tickTrades = [];
    let lastTradePricePaise = null;
    let volume = 0;

    while (
      this.openBids.length > 0 &&
      this.openAsks.length > 0 &&
      this.openBids[0].limitPricePaise >= this.openAsks[0].limitPricePaise
    ) {
      const bestBid = this.openBids[0];
      const bestAsk = this.openAsks[0];

      // Prevent self-trade by cancelling older resting order if same trader crosses own order
      if (bestBid.traderId === bestAsk.traderId) {
        if (bestBid.seq < bestAsk.seq) {
          bestBid.status = 'CANCELLED';
          bestBid.rejectionReason = 'self_trade_prevention';
          bestBid.remainingQty = 0;
          this.openBids.shift();
        } else {
          bestAsk.status = 'CANCELLED';
          bestAsk.rejectionReason = 'self_trade_prevention';
          bestAsk.remainingQty = 0;
          this.openAsks.shift();
        }
        continue;
      }

      const execPricePaise =
        bestBid.seq < bestAsk.seq ? bestBid.limitPricePaise : bestAsk.limitPricePaise;
      const fillQty = Math.min(bestBid.remainingQty, bestAsk.remainingQty);

      const buyer = tradersById.get(bestBid.traderId);
      const seller = tradersById.get(bestAsk.traderId);

      const trade = this._executeFill({
        tick,
        bid: bestBid,
        ask: bestAsk,
        buyer,
        seller,
        fillQty,
        execPricePaise,
        mechanism: 'continuous_book'
      });

      tickTrades.push(trade);
      lastTradePricePaise = execPricePaise;
      volume += fillQty;

      if (bestBid.remainingQty === 0) this.openBids.shift();
      if (bestAsk.remainingQty === 0) this.openAsks.shift();
    }

    return { trades: tickTrades, lastTradePricePaise, volume };
  }

  matchCallAuction({ tick, tradersById, referencePricePaise }) {
    this._sortBook();
    if (this.openBids.length === 0 || this.openAsks.length === 0) {
      return {
        trades: [],
        clearingPricePaise: null,
        volume: 0,
        imbalance: 0
      };
    }

    const priceSet = new Set();
    for (const b of this.openBids) priceSet.add(b.limitPricePaise);
    for (const a of this.openAsks) priceSet.add(a.limitPricePaise);
    const candidatePrices = Array.from(priceSet).sort((a, b) => a - b);

    let bestPricePaise = null;
    let maxVolume = 0;
    let minImbalance = Infinity;
    let minRefDist = Infinity;

    for (const p of candidatePrices) {
      let demand = 0;
      for (const b of this.openBids) {
        if (b.limitPricePaise >= p) demand += b.remainingQty;
      }
      let supply = 0;
      for (const a of this.openAsks) {
        if (a.limitPricePaise <= p) supply += a.remainingQty;
      }
      const vol = Math.min(demand, supply);
      if (vol <= 0) continue;

      const imbalance = Math.abs(demand - supply);
      const refDist = Math.abs(p - referencePricePaise);

      const isBetter =
        vol > maxVolume ||
        (vol === maxVolume && imbalance < minImbalance) ||
        (vol === maxVolume && imbalance === minImbalance && refDist < minRefDist);

      if (isBetter) {
        maxVolume = vol;
        minImbalance = imbalance;
        minRefDist = refDist;
        bestPricePaise = p;
      }
    }

    if (!bestPricePaise || maxVolume <= 0) {
      return {
        trades: [],
        clearingPricePaise: null,
        volume: 0,
        imbalance: 0
      };
    }

    // Match eligible bids (>= bestPricePaise) and asks (<= bestPricePaise) at uniform bestPricePaise
    const auctionTrades = [];
    let matchedVol = 0;
    let bidIdx = 0;
    let askIdx = 0;

    while (
      bidIdx < this.openBids.length &&
      askIdx < this.openAsks.length &&
      this.openBids[bidIdx].limitPricePaise >= bestPricePaise &&
      this.openAsks[askIdx].limitPricePaise <= bestPricePaise
    ) {
      const bid = this.openBids[bidIdx];
      const ask = this.openAsks[askIdx];

      if (bid.remainingQty <= 0) {
        bidIdx += 1;
        continue;
      }
      if (ask.remainingQty <= 0) {
        askIdx += 1;
        continue;
      }
      if (bid.traderId === ask.traderId) {
        // Skip self-crossing pair in auction
        askIdx += 1;
        continue;
      }

      const fillQty = Math.min(bid.remainingQty, ask.remainingQty);
      const buyer = tradersById.get(bid.traderId);
      const seller = tradersById.get(ask.traderId);

      const trade = this._executeFill({
        tick,
        bid,
        ask,
        buyer,
        seller,
        fillQty,
        execPricePaise: bestPricePaise,
        mechanism: 'call_auction'
      });

      auctionTrades.push(trade);
      matchedVol += fillQty;

      if (bid.remainingQty === 0) bidIdx += 1;
      if (ask.remainingQty === 0) askIdx += 1;
    }

    this._sortBook();
    return {
      trades: auctionTrades,
      clearingPricePaise: bestPricePaise,
      volume: matchedVol,
      imbalance: minImbalance
    };
  }

  _executeFill({ tick, bid, ask, buyer, seller, fillQty, execPricePaise, mechanism }) {
    const costPaise = fillQty * execPricePaise;
    if (buyer.cashPaise < costPaise) {
      throw new Error(`Invariant violation: buyer ${buyer.traderId} insufficient cashPaise`);
    }
    if (seller.shares < fillQty) {
      throw new Error(`Invariant violation: seller ${seller.traderId} insufficient shares`);
    }

    buyer.cashPaise -= costPaise;
    buyer.shares += fillQty;
    seller.cashPaise += costPaise;
    seller.shares -= fillQty;

    bid.remainingQty -= fillQty;
    ask.remainingQty -= fillQty;
    bid.status = bid.remainingQty === 0 ? 'FILLED' : 'PARTIAL';
    ask.status = ask.remainingQty === 0 ? 'FILLED' : 'PARTIAL';

    this.tradeCounter += 1;
    const execPrice = execPricePaise / 100;
    const trade = {
      tradeId: `${this.simulationId}-TRD-${String(this.tradeCounter).padStart(4, '0')}`,
      simulationId: this.simulationId,
      tick,
      price: execPrice,
      quantity: fillQty,
      buyOrderId: bid.orderId,
      sellOrderId: ask.orderId,
      buyerId: buyer.traderId,
      sellerId: seller.traderId,
      mechanism
    };
    this.allTrades.push(trade);

    buyer.tradingHistory.push({
      tick,
      role: 'BUY',
      quantity: fillQty,
      price: execPrice,
      mechanism
    });
    seller.tradingHistory.push({
      tick,
      role: 'SELL',
      quantity: fillQty,
      price: execPrice,
      mechanism
    });

    return trade;
  }

  getBookSnapshot() {
    this._sortBook();
    return {
      bestBid: this.openBids[0]?.limitPrice || null,
      bestAsk: this.openAsks[0]?.limitPrice || null,
      bidDepth: this.openBids.reduce((acc, b) => acc + b.remainingQty, 0),
      askDepth: this.openAsks.reduce((acc, a) => acc + a.remainingQty, 0),
      openOrderCount: this.openBids.length + this.openAsks.length
    };
  }
}
